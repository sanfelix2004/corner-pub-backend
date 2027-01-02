package com.corner.pub.service;

import com.corner.pub.dto.request.EventRequest;
import com.corner.pub.dto.request.RunClubEmailRequest;
import com.corner.pub.dto.request.RunClubEventRequest;
import com.corner.pub.dto.request.RunClubRegistrationUpdateRequest;
import com.corner.pub.dto.response.EventRegistrationResponse;
import com.corner.pub.dto.response.EventResponse;
import com.corner.pub.exception.CornerPubException;
import com.corner.pub.model.Event;
import com.corner.pub.model.EventRegistration;
import com.corner.pub.model.User;
import com.corner.pub.repository.EventRegistrationRepository;
import com.corner.pub.repository.EventRepository;
import com.corner.pub.repository.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

@Service
public class RunClubService {

    private static final ZoneId ROME = ZoneId.of("Europe/Rome");
    private static final Pattern TICKET = Pattern.compile("CRC-[A-Z0-9]{6,12}");

    private final EventRepository eventRepository;
    private final EventRegistrationRepository registrationRepository;
    private final UserRepository userRepository;
    private final EventService eventService;
    private final EventRegistrationService registrationService;
    private final RunClubTicketService ticketService;
    private final MailService mailService;

    public RunClubService(EventRepository eventRepository,
                          EventRegistrationRepository registrationRepository,
                          UserRepository userRepository,
                          EventService eventService,
                          EventRegistrationService registrationService,
                          RunClubTicketService ticketService,
                          MailService mailService) {
        this.eventRepository = eventRepository;
        this.registrationRepository = registrationRepository;
        this.userRepository = userRepository;
        this.eventService = eventService;
        this.registrationService = registrationService;
        this.ticketService = ticketService;
        this.mailService = mailService;
    }

    @Transactional(readOnly = true)
    public List<EventResponse> listPublic() {
        return eventRepository.findByRunClubTrueAndDataAfterOrderByDataAsc(LocalDateTime.now(ROME)).stream()
                .filter(event -> !event.isAnnullata())
                .filter(this::isOccurrence)
                .map(this::map)
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public List<EventResponse> listAdmin() {
        return eventRepository.findByRunClubTrueOrderByDataAsc().stream()
                .filter(this::isOccurrence)
                .map(this::map)
                .collect(Collectors.toList());
    }

    @Transactional
    public EventResponse create(RunClubEventRequest request) {
        validate(request, true);
        EventRequest eventRequest = new EventRequest();
        eventRequest.setTitolo(request.getTitolo().trim());
        eventRequest.setDescrizione(blankToNull(request.getDescrizione()));
        eventRequest.setData(request.getData());
        eventRequest.setPostiTotali(request.getPostiTotali());
        eventRequest.setLuogo(request.getLuogo().trim());
        eventRequest.setDistanza(request.getDistanza().trim());
        eventRequest.setRitmo(blankToNull(request.getRitmo()));
        eventRequest.setQuotaEuro(request.getQuotaEuro() == null ? 0 : request.getQuotaEuro());
        eventRequest.setRunClub(true);
        eventRequest.setSpeciale(false);
        // Le uscite Run Club sono sempre a giornata singola.
        eventRequest.setRicorrente(false);
        eventRequest.setGiornoSettimana(null);
        eventRequest.setDataFine(null);
        EventResponse created = eventService.createEvent(eventRequest, null);
        Event event = requireRun(created.getId());
        applyPostiSenzaMaglietta(event, request);
        return map(eventRepository.save(event));
    }

    @Transactional
    public EventResponse update(Long id, RunClubEventRequest request) {
        validate(request, false);
        Event event = requireRun(id);
        event.setTitolo(request.getTitolo().trim());
        event.setDescrizione(blankToNull(request.getDescrizione()));
        event.setData(request.getData());
        event.setPostiTotali(request.getPostiTotali());
        event.setLuogo(request.getLuogo().trim());
        event.setDistanza(request.getDistanza().trim());
        event.setRitmo(blankToNull(request.getRitmo()));
        event.setQuotaEuro(request.getQuotaEuro() == null ? 0 : request.getQuotaEuro());
        applyPostiSenzaMaglietta(event, request);
        event.setRicorrente(false);
        event.setGiornoSettimana(null);
        event.setGiorniSettimana(null);
        event.setDataFine(null);
        return map(eventRepository.save(event));
    }

    @Transactional
    public EventRegistrationResponse updateRegistration(Long registrationId, RunClubRegistrationUpdateRequest request) {
        EventRegistration registration = registrationRepository.findById(registrationId)
                .orElseThrow(() -> new CornerPubException("Iscrizione non trovata."));
        if (registration.getEvent() == null || !registration.getEvent().isRunClub()) {
            throw new CornerPubException("Iscrizione non trovata.");
        }
        if (request == null) {
            throw new CornerPubException("Dati mancanti.");
        }
        String name = blankToNull(request.getName());
        String surname = blankToNull(request.getSurname());
        String phone = request.getPhone() == null ? null : request.getPhone().replaceAll("\\D", "");
        String email = blankToNull(request.getEmail());
        if (name == null || surname == null) {
            throw new CornerPubException("Nome e cognome sono obbligatori.");
        }
        if (phone == null || phone.length() < 8 || phone.length() > 15) {
            throw new CornerPubException("Telefono non valido.");
        }
        if (email == null || !email.matches("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$") || email.length() > 120) {
            throw new CornerPubException("Email non valida.");
        }
        String pace = blankToNull(request.getPaceCategory());
        if (pace != null && !List.of("Facile 6:00/km", "Medio 5:00/km", "Veloce 4:15/km").contains(pace)) {
            throw new CornerPubException("Fascia di passo non valida.");
        }
        User user = registration.getUser();
        if (user == null) {
            throw new CornerPubException("Partecipante non trovato.");
        }
        if (!phone.equals(user.getPhone())) {
            userRepository.findByPhone(phone).ifPresent(other -> {
                if (!other.getId().equals(user.getId())) {
                    throw new CornerPubException("Esiste già un runner con questo telefono.");
                }
            });
            user.setPhone(phone);
        }
        user.setName(name);
        user.setSurname(surname);
        userRepository.save(user);

        registration.setEmail(email.toLowerCase(Locale.ROOT));
        if (pace != null) {
            registration.setPaceCategory(pace);
        }
        String note = blankToNull(request.getNote());
        if (note != null && note.length() > 250) {
            note = note.substring(0, 250);
        }
        registration.setNote(note);
        if (request.getPhotoConsent() != null) {
            registration.setPhotoConsent(request.getPhotoConsent());
        }
        applyPaymentStatus(registration, request.getPaymentStatus());
        return registrationService.toResponse(registrationRepository.save(registration));
    }

    @Transactional
    public EventResponse setAnnullata(Long id, boolean annullata) {
        Event event = requireRun(id);
        event.setAnnullata(annullata);
        return map(eventRepository.save(event));
    }

    @Transactional
    public EventResponse setCover(Long id, MultipartFile cover) {
        requireRun(id);
        if (cover == null || cover.isEmpty()) {
            throw new CornerPubException("Carica una foto di copertina.");
        }
        return eventService.replacePoster(id, cover);
    }

    @Transactional
    public EventResponse clearCover(Long id) {
        requireRun(id);
        return eventService.deletePoster(id);
    }

    @Transactional
    public void delete(Long id) {
        requireRun(id);
        long iscritti = registrationRepository.countByEventId(id);
        if (iscritti > 0) {
            throw new CornerPubException(
                    "Ci sono iscritti. Annulla l'uscita oppure rimuovi prima le iscrizioni.");
        }
        eventService.deleteEvent(id);
    }

    @Transactional(readOnly = true)
    public List<EventRegistrationResponse> attendees(Long eventId) {
        requireRun(eventId);
        return registrationService.getRegistrationsByEventId(eventId);
    }

    /** Scrive a un iscritto: l'indirizzo è sempre quello salvato nell'iscrizione. */
    public void sendEmail(Long registrationId, RunClubEmailRequest request) {
        EventRegistration registration = registrationRepository.findById(registrationId)
                .filter(found -> found.getEvent().isRunClub())
                .orElseThrow(() -> new CornerPubException("Iscrizione non trovata."));
        String subject = request.oggetto() == null ? "" : request.oggetto().replaceAll("\\s+", " ").trim();
        String text = request.testo() == null ? "" : request.testo().trim();
        if (subject.isEmpty() || subject.length() > 150 || text.isEmpty() || text.length() > 4000) {
            throw new CornerPubException("Scrivi oggetto e messaggio, senza superare la lunghezza massima.");
        }
        String email = blankToNull(registration.getEmail());
        if (!request.prova() && email == null) {
            throw new CornerPubException("Questo iscritto non ha un'email.");
        }
        mailService.sendRunClubMessage(request.prova() ? null : email, subject, text);
    }

    @Transactional
    public void unregister(Long eventId, Long userId) {
        requireRun(eventId);
        registrationService.unregister(eventId, userId);
    }

    @Transactional(readOnly = true)
    public Map<String, Object> recover(Long eventId, String phone) {
        Event event = requireRun(eventId);
        String digits = phone == null ? "" : phone.replaceAll("\\D", "");
        EventRegistration registration = registrationRepository.findByEventIdAndUser_Phone(event.getId(), digits)
                .orElseThrow(() -> new CornerPubException(
                        "Nessuna iscrizione trovata con questo numero per l'uscita scelta."));
        if (registration.getTicketCode() == null || registration.getTicketCode().isBlank()) {
            throw new CornerPubException("Il pass non è ancora disponibile. Scrivi al Corner.");
        }
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("ticketCode", registration.getTicketCode());
        body.put("name", registration.getUser().getName());
        body.put("surname", registration.getUser().getSurname());
        body.put("eventId", event.getId());
        body.put("eventTitle", event.getTitolo());
        return body;
    }

    @Transactional(readOnly = true)
    public byte[] pdf(String rawCode) {
        EventRegistration registration = requireTicket(rawCode);
        registration.getUser().getName();
        registration.getUser().getSurname();
        registration.getEvent().getTitolo();
        registration.getEvent().getData();
        registration.getEvent().getLuogo();
        registration.getEvent().isAnnullata();
        registration.quotaDovuta();
        registration.getPaceCategory();
        registration.getPaymentStatus();
        return ticketService.render(registration);
    }

    @Transactional
    public Map<String, Object> checkIn(String rawCode, String action) {
        EventRegistration registration = requireTicket(rawCode);
        String mode = action == null || action.isBlank() ? "presente-incassa" : action.trim();
        if (!java.util.List.of("presente", "incassa", "presente-incassa").contains(mode)) {
            throw new CornerPubException("Azione di check-in non valida.");
        }
        boolean alreadyPresent = registration.getCheckedInAt() != null;
        boolean alreadyPaid = "PAID".equals(registration.getPaymentStatus()) || "FREE".equals(registration.getPaymentStatus());
        int quota = registration.quotaDovuta();
        if ("incassa".equals(mode) || "presente-incassa".equals(mode)) {
            if (quota > 0 && !"PAID".equals(registration.getPaymentStatus())) {
                registration.setPaymentStatus("PAID");
                registration.setPaidAt(LocalDateTime.now(ROME));
            }
        }
        if (!"incassa".equals(mode) && !alreadyPresent) {
            registration.setCheckedInAt(LocalDateTime.now(ROME));
        }
        registrationRepository.save(registration);
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("alreadyCheckedIn", alreadyPresent && !"incassa".equals(mode));
        body.put("alreadyPaid", alreadyPaid);
        body.put("registration", registrationService.toResponse(registration));
        return body;
    }

    @Transactional
    public Map<String, Object> undoCheckIn(String rawCode) {
        EventRegistration registration = requireTicket(rawCode);
        registration.setCheckedInAt(null);
        registrationRepository.save(registration);
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("alreadyCheckedIn", false);
        body.put("registration", registrationService.toResponse(registration));
        return body;
    }

    @Transactional
    public Map<String, Object> undoPayment(String rawCode) {
        EventRegistration registration = requireTicket(rawCode);
        int quota = registration.quotaDovuta();
        registration.setPaidAt(null);
        registration.setPaymentStatus(quota > 0 ? "PENDING_PAYMENT" : "FREE");
        registrationRepository.save(registration);
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("registration", registrationService.toResponse(registration));
        return body;
    }

    private EventRegistration requireTicket(String rawCode) {
        String code = normalizeCode(rawCode);
        return registrationRepository.findByTicketCode(code)
                .orElseThrow(() -> new CornerPubException("Pass non trovato. Controlla il codice."));
    }

    private Event requireRun(Long id) {
        Event event = eventRepository.findById(id)
                .orElseThrow(() -> new CornerPubException("Uscita non trovata"));
        if (!event.isRunClub()) {
            throw new CornerPubException("Uscita non trovata");
        }
        return event;
    }

    private boolean isOccurrence(Event event) {
        return !(event.isRicorrente() && event.getParentEvent() == null);
    }

    private EventResponse map(Event event) {
        long totale = registrationRepository.sumPartecipantiByEventId(event.getId()).orElse(0L);
        long senzaMaglietta = registrationRepository.sumSenzaMagliettaByEventId(event.getId());
        EventResponse response = new EventResponse(event, totale - senzaMaglietta);
        response.setOccupatiSenzaMaglietta(senzaMaglietta);
        response.setFigliCount((int) eventRepository.countByParentEventId(event.getId()));
        return response;
    }

    private void applyPostiSenzaMaglietta(Event event, RunClubEventRequest request) {
        if (request.getPostiSenzaMaglietta() != null) {
            event.setPostiSenzaMaglietta(request.getPostiSenzaMaglietta());
        }
        if (request.getQuotaSenzaMagliettaEuro() != null) {
            event.setQuotaSenzaMagliettaEuro(request.getQuotaSenzaMagliettaEuro());
        }
    }

    private void applyPaymentStatus(EventRegistration registration, String rawStatus) {
        if (rawStatus == null || rawStatus.isBlank()) {
            return;
        }
        String status = rawStatus.trim().toUpperCase(Locale.ROOT);
        int quota = registration.quotaDovuta();
        if (quota <= 0) {
            registration.setPaymentStatus("FREE");
            registration.setPaidAt(null);
            return;
        }
        if ("FREE".equals(status) && quota <= 0) {
            registration.setPaymentStatus("FREE");
            registration.setPaidAt(null);
            return;
        }
        if ("PAID".equals(status)) {
            registration.setPaymentStatus("PAID");
            if (registration.getPaidAt() == null) {
                registration.setPaidAt(LocalDateTime.now(ROME));
            }
            return;
        }
        if ("PENDING_PAYMENT".equals(status) || "UNPAID".equals(status) || "DA_PAGARE".equals(status)) {
            registration.setPaymentStatus("PENDING_PAYMENT");
            registration.setPaidAt(null);
            return;
        }
        throw new CornerPubException("Stato pagamento non valido.");
    }

    private void validate(RunClubEventRequest request, boolean creating) {
        if (request == null) {
            throw new CornerPubException("Dati mancanti.");
        }
        if (request.getTitolo() == null || request.getTitolo().isBlank()) {
            throw new CornerPubException("Il titolo è obbligatorio.");
        }
        if (request.getTitolo().trim().length() > 100) {
            throw new CornerPubException("Il titolo non può superare i 100 caratteri.");
        }
        if (request.getData() == null) {
            throw new CornerPubException("Data e ora di ritrovo sono obbligatorie.");
        }
        if (creating && !request.getData().isAfter(LocalDateTime.now(ROME))) {
            throw new CornerPubException("La data di ritrovo deve essere nel futuro.");
        }
        if (request.getPostiTotali() == null || request.getPostiTotali() < 1) {
            throw new CornerPubException("Indica i posti disponibili, almeno 1.");
        }
        if (request.getLuogo() == null || request.getLuogo().isBlank()) {
            throw new CornerPubException("Il ritrovo è obbligatorio.");
        }
        if (request.getLuogo().trim().length() > 180) {
            throw new CornerPubException("Il ritrovo è troppo lungo.");
        }
        if (request.getDistanza() == null || request.getDistanza().isBlank()) {
            throw new CornerPubException("La distanza è obbligatoria.");
        }
        if (request.getDistanza().trim().length() > 40) {
            throw new CornerPubException("La distanza è troppo lunga.");
        }
        if (request.getRitmo() != null && request.getRitmo().trim().length() > 40) {
            throw new CornerPubException("Il ritmo è troppo lungo.");
        }
        if (request.getQuotaEuro() != null && request.getQuotaEuro() < 0) {
            throw new CornerPubException("La quota non può essere negativa.");
        }
        if (request.getPostiSenzaMaglietta() != null && request.getPostiSenzaMaglietta() < 0) {
            throw new CornerPubException("I posti senza maglietta non possono essere negativi.");
        }
        if (request.getQuotaSenzaMagliettaEuro() != null && request.getQuotaSenzaMagliettaEuro() < 0) {
            throw new CornerPubException("La quota senza maglietta non può essere negativa.");
        }
        if (request.getDescrizione() != null && request.getDescrizione().trim().length() > 240) {
            throw new CornerPubException("La descrizione può avere al massimo 240 caratteri.");
        }
    }

    private String normalizeCode(String raw) {
        if (raw == null || raw.isBlank()) {
            throw new CornerPubException("Inserisci il codice del pass.");
        }
        Matcher matcher = TICKET.matcher(raw.trim().toUpperCase(Locale.ROOT));
        if (!matcher.find()) {
            throw new CornerPubException("Codice pass non valido.");
        }
        return matcher.group();
    }

    private String blankToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
