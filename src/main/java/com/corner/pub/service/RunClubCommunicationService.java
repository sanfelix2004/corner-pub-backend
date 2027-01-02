package com.corner.pub.service;

import com.corner.pub.dto.response.RunClubCommunicationResponse;
import com.corner.pub.exception.CornerPubException;
import com.corner.pub.model.Event;
import com.corner.pub.model.EventRegistration;
import com.corner.pub.model.RunClubCommunication;
import com.corner.pub.model.RunClubCommunicationRecipient;
import com.corner.pub.model.RunClubCommunicationRecipient.Status;
import com.corner.pub.model.RunClubWhatsAppOptOut;
import com.corner.pub.repository.EventRegistrationRepository;
import com.corner.pub.repository.EventRepository;
import com.corner.pub.repository.RunClubCommunicationRepository;
import com.corner.pub.repository.RunClubWhatsAppOptOutRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Storico e avanzamento delle comunicazioni WhatsApp Run Club. Il server non invia nulla:
 * le chat le apre il browser dello staff, che conferma ogni invio.
 */
@Service
public class RunClubCommunicationService {

    private static final ZoneId ROME = ZoneId.of("Europe/Rome");
    private static final int MAX_MESSAGE = 1500;
    private static final Set<String> IMAGES = Set.of("image/jpeg", "image/png", "image/webp", "image/gif");

    private final RunClubCommunicationRepository communicationRepository;
    private final RunClubWhatsAppOptOutRepository optOutRepository;
    private final EventRepository eventRepository;
    private final EventRegistrationRepository registrationRepository;
    private final StorageService storageService;

    public RunClubCommunicationService(RunClubCommunicationRepository communicationRepository,
                                       RunClubWhatsAppOptOutRepository optOutRepository,
                                       EventRepository eventRepository,
                                       EventRegistrationRepository registrationRepository,
                                       StorageService storageService) {
        this.communicationRepository = communicationRepository;
        this.optOutRepository = optOutRepository;
        this.eventRepository = eventRepository;
        this.registrationRepository = registrationRepository;
        this.storageService = storageService;
    }

    @Transactional(readOnly = true)
    public List<RunClubCommunicationResponse> list() {
        return communicationRepository.findAllByOrderByIdDesc().stream()
                .map(row -> RunClubCommunicationResponse.of(row, false))
                .toList();
    }

    @Transactional
    public RunClubCommunicationResponse create(Long eventId, String message, Set<Long> registrationIds,
                                               MultipartFile poster) {
        Event event = eventRepository.findById(eventId)
                .filter(Event::isRunClub)
                .orElseThrow(() -> new CornerPubException("Uscita non trovata"));
        String text = message == null ? "" : message.replace("\r\n", "\n").trim();
        if (text.isEmpty() || text.length() > MAX_MESSAGE) {
            throw new CornerPubException("Scrivi un messaggio, al massimo " + MAX_MESSAGE + " caratteri.");
        }
        List<EventRegistration> chosen = contactable(eventId).values().stream()
                .filter(row -> registrationIds.contains(row.getId()))
                .sorted(Comparator.comparing(EventRegistration::getId))
                .toList();
        if (chosen.isEmpty()) {
            throw new CornerPubException("Scegli almeno un partecipante.");
        }
        if (chosen.size() != registrationIds.size()) {
            throw new CornerPubException("L'elenco degli iscritti è cambiato. Ricarica la pagina e riprova.");
        }
        RunClubCommunication communication = new RunClubCommunication();
        communication.setEventId(eventId);
        communication.setEventTitle(event.getTitolo());
        communication.setEventDate(event.getData());
        communication.setMessage(text);
        communication.setCreatedAt(LocalDateTime.now(ROME));
        chosen.forEach(row -> communication.getRecipients()
                .add(new RunClubCommunicationRecipient(communication, row.getId())));
        RunClubCommunication saved = communicationRepository.save(communication);
        if (poster != null && !poster.isEmpty()) {
            saved.setPosterUrl(storePoster(saved.getId(), poster));
        }
        return RunClubCommunicationResponse.of(saved, true);
    }

    /** Chi nel frattempo ha annullato l'iscrizione o chiesto di non essere contattato esce dalla coda. */
    @Transactional
    public RunClubCommunicationResponse detail(Long id) {
        RunClubCommunication communication = require(id);
        Set<Long> contactable = contactable(communication.getEventId()).keySet();
        communication.getRecipients().stream()
                .filter(row -> row.isPending() && !contactable.contains(row.getRegistrationId()))
                .forEach(row -> row.mark(Status.NON_INVIATO, LocalDateTime.now(ROME)));
        return RunClubCommunicationResponse.of(communication, true);
    }

    @Transactional
    public RunClubCommunicationResponse mark(Long id, Long registrationId, Status status) {
        RunClubCommunication communication = require(id);
        communication.getRecipients().stream()
                .filter(row -> row.getRegistrationId().equals(registrationId))
                .findFirst()
                .orElseThrow(() -> new CornerPubException("Destinatario non trovato."))
                .mark(status, LocalDateTime.now(ROME));
        communication.setClosedAt(null);
        return detail(id);
    }

    @Transactional
    public RunClubCommunicationResponse close(Long id) {
        RunClubCommunication communication = require(id);
        communication.setClosedAt(LocalDateTime.now(ROME));
        return RunClubCommunicationResponse.of(communication, true);
    }

    @Transactional(readOnly = true)
    public List<Long> optOuts() {
        return optOutRepository.findAll().stream().map(RunClubWhatsAppOptOut::getUserId).toList();
    }

    @Transactional
    public void setOptOut(Long userId, boolean optedOut) {
        if (!optedOut) {
            optOutRepository.deleteById(userId);
        } else if (!optOutRepository.existsById(userId)) {
            optOutRepository.save(new RunClubWhatsAppOptOut(userId, LocalDateTime.now(ROME)));
        }
    }

    private Map<Long, EventRegistration> contactable(Long eventId) {
        Set<Long> optedOut = Set.copyOf(optOuts());
        return registrationRepository.findByEventId(eventId).stream()
                .filter(row -> !optedOut.contains(row.getUser().getId()))
                .collect(Collectors.toMap(EventRegistration::getId, Function.identity()));
    }

    private RunClubCommunication require(Long id) {
        return communicationRepository.findById(id)
                .orElseThrow(() -> new CornerPubException("Comunicazione non trovata."));
    }

    private String storePoster(Long id, MultipartFile poster) {
        String type = poster.getContentType() == null ? "" : poster.getContentType().toLowerCase(Locale.ROOT);
        String name = poster.getOriginalFilename() == null ? "" : poster.getOriginalFilename().toLowerCase(Locale.ROOT);
        if (!IMAGES.contains(type) || !name.matches(".+\\.(jpe?g|png|webp|gif)")) {
            throw new CornerPubException("La locandina deve essere jpg, png, webp o gif.");
        }
        try {
            return storageService.publicUrl(storageService.store("run-club-locandine", String.valueOf(id), poster));
        } catch (IOException e) {
            throw new CornerPubException("Non riesco a salvare la locandina.");
        }
    }
}
