package com.corner.pub.service;

import com.corner.pub.dto.request.EventRegistrationRequest;
import com.corner.pub.dto.response.EventRegistrationResponse;
import com.corner.pub.dto.response.EventResponse;
import com.corner.pub.dto.response.UserResponse;
import com.corner.pub.exception.CornerPubException;
import com.corner.pub.exception.resourcenotfound.ResourceNotFoundException;
import com.corner.pub.model.Event;
import com.corner.pub.model.EventRegistration;
import com.corner.pub.model.User;
import com.corner.pub.repository.EventRegistrationRepository;
import com.corner.pub.repository.EventRepository;
import com.corner.pub.repository.UserRepository;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.beans.factory.annotation.Value; // aggiunto
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.concurrent.ThreadLocalRandom;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
public class EventRegistrationService {

    private final UserRepository userRepository;
    private final EventRepository eventRepository;
    private final EventRegistrationRepository registrationRepository;
    private final MailService mailService;
    private final BookingSettingsService bookingSettingsService;
    private final String privacyPolicyVersion;
    private final String rulesVersion;
    private final String publicBaseUrl;
    private static final ZoneId ROME = ZoneId.of("Europe/Rome");
    private static final String TICKET_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

    public EventRegistrationService(UserRepository userRepository,
            EventRepository eventRepository,
            EventRegistrationRepository registrationRepository,
            MailService mailService,
            BookingSettingsService bookingSettingsService,
            @Value("${privacy.policy.version}") String privacyPolicyVersion,
            @Value("${runclub.rules.version:v1.0}") String rulesVersion,
            @Value("${app.public-base-url:https://cornerpubgiovinazzo.com}") String publicBaseUrl) {
        this.userRepository = userRepository;
        this.eventRepository = eventRepository;
        this.registrationRepository = registrationRepository;
        this.mailService = mailService;
        this.bookingSettingsService = bookingSettingsService;
        this.privacyPolicyVersion = privacyPolicyVersion;
        this.rulesVersion = rulesVersion;
        this.publicBaseUrl = publicBaseUrl.endsWith("/")
                ? publicBaseUrl.substring(0, publicBaseUrl.length() - 1)
                : publicBaseUrl;
    }

    // -----------------------------
    // CREATE
    // -----------------------------
    @Transactional
    public EventRegistrationResponse register(Long eventId, EventRegistrationRequest request) {
        return register(eventId, request, true);
    }

    /**
     * @param enforcePublicGate se true (sito pubblico) rispetta il blocco “siamo pieni”;
     *                          se false (back office) permette comunque l'inserimento.
     */
    @Transactional
    public EventRegistrationResponse register(Long eventId, EventRegistrationRequest request, boolean enforcePublicGate) {
        Event event = eventRepository.findById(eventId)
                .orElseThrow(() -> new CornerPubException("Evento non trovato"));

        if (event.isRunClub()) {
            prepareRunClubRequest(request);
        }

        if (enforcePublicGate && !event.isRunClub()) {
            bookingSettingsService.assertEventBookingsOpen();
        }

        User user = userRepository.findByPhone(request.getPhone())
                .map(existingUser -> {
                    if (request.getName() != null && !request.getName().isBlank()) {
                        existingUser.setName(request.getName().trim());
                    }
                    if (request.getSurname() != null && !request.getSurname().isBlank()) {
                        existingUser.setSurname(request.getSurname().trim());
                    }
                    if (existingUser.getPrivacyPolicyVersion() == null) {
                        existingUser.setPrivacyPolicyVersion(privacyPolicyVersion);
                    }
                    return userRepository.save(existingUser);
                })
                .orElseGet(() -> {
                    User newUser = new User();
                    newUser.setName(request.getName() == null ? null : request.getName().trim());
                    newUser.setSurname(request.getSurname() == null ? null : request.getSurname().trim());
                    newUser.setPhone(request.getPhone());
                    newUser.setPrivacyPolicyVersion(privacyPolicyVersion); // Imposta versione
                    return userRepository.save(newUser);
                });

        // GDPR Strict Compliance
        if (!Boolean.TRUE.equals(request.getPrivacyAccepted())) {
            throw new com.corner.pub.exception.badrequest.PrivacyException(
                    event.isRunClub()
                            ? "Per iscriverti al Run Club devi accettare l'informativa privacy."
                            : "Per iscriverti all'evento devi accettare il trattamento dei dati personali.");
        }

        LocalDate eventDate;
        LocalTime eventTime = null;
        if (event.isRunClub()) {
            eventDate = event.getData().toLocalDate();
            if (registrationRepository.existsByUserIdAndEventId(user.getId(), eventId)) {
                throw new CornerPubException("Sei già iscritto a questa uscita.");
            }
            if (event.isAnnullata()) {
                throw new CornerPubException(enforcePublicGate
                        ? "Questa uscita è stata annullata."
                        : "L'uscita è annullata. Riapri l'uscita prima di aggiungere iscritti.");
            }
            if (enforcePublicGate && !event.getData().isAfter(LocalDateTime.now(ROME))) {
                throw new CornerPubException("Le iscrizioni per questa uscita sono chiuse.");
            }
            if (hasEventSameDay(user.getPhone(), eventDate, true)) {
                throw new CornerPubException("Sei già iscritto a un'uscita del Run Club in questo giorno.");
            }
        } else {
            eventDate = resolveOccurrence(event, request.getOccurrenceDate());
            if (!RecurrenceSupport.isValidOccurrence(event, eventDate)) {
                throw new CornerPubException("La data scelta non è valida per questo evento");
            }
            if (eventDate.isBefore(LocalDate.now(ROME))) {
                throw new CornerPubException("Non puoi prenotarti per una data già passata");
            }
            eventTime = resolveTime(eventDate, request.getOccurrenceTime());
            if (registrationRepository.existsByUserIdAndEventIdAndOccurrenceDate(user.getId(), eventId, eventDate)) {
                throw new CornerPubException("Sei già iscritto a questo evento in quella data");
            }
            if (hasEventSameDay(user.getPhone(), eventDate, false)) {
                throw new CornerPubException("Non puoi registrarti: sei già iscritto a un evento nello stesso giorno.");
            }
        }

        boolean senzaMaglietta = event.isRunClub() && Boolean.TRUE.equals(request.getSenzaMaglietta());
        if (senzaMaglietta) {
            int posti = event.hasPostiSenzaMaglietta() ? event.getPostiSenzaMaglietta() : 0;
            if (registrationRepository.sumSenzaMagliettaByEventId(eventId) + 1 > posti) {
                throw new CornerPubException("I posti senza maglietta sono esauriti.");
            }
        } else if (event.getPostiTotali() != null) {
            long iscritti = event.isRunClub()
                    ? getTotalePartecipantiByEventId(eventId)
                    : registrationRepository
                            .sumPartecipantiByEventIdAndOccurrenceDate(eventId, eventDate)
                            .orElse(0L);
            if (iscritti + request.getPartecipanti() > event.getPostiTotali()) {
                throw new CornerPubException(event.isRunClub() && event.hasPostiSenzaMaglietta()
                        ? "I posti con maglietta sono esauriti. Ricarica la pagina per vedere i posti senza maglietta."
                        : "Posti esauriti per questo evento");
            }
        }

        // Allergeni Guard
        if (request.getAllergensNote() != null && !request.getAllergensNote().trim().isEmpty()) {
            if (!Boolean.TRUE.equals(request.getAllergensConsent())) {
                throw new com.corner.pub.exception.badrequest.AllergenException(
                        "Per inserire allergeni è necessario acconsentire al trattamento di questi dati.");
            }
        }

        EventRegistration registration = new EventRegistration();
        registration.setUser(user);
        registration.setEvent(event);
        registration.setOccurrenceDate(eventDate);
        registration.setOccurrenceTime(eventTime);
        registration.setNote(request.getNote());
        registration.setPartecipanti(request.getPartecipanti());
        registration.setPrivacyPolicyVersion(privacyPolicyVersion); // Imposta versione
        if (event.isRunClub()) {
            registration.setPartecipanti(1);
            registration.setTicketCode(newTicketCode());
            registration.setRulesAccepted(true);
            registration.setRulesVersion(rulesVersion);
            registration.setFitnessDeclared(true);
            registration.setPhotoConsent(Boolean.TRUE.equals(request.getPhotoConsent()));
            registration.setEmail(request.getEmail());
            registration.setPaceCategory(request.getPaceCategory());
            registration.setSenzaMaglietta(senzaMaglietta);
            registration.setPaymentStatus(registration.quotaDovuta() > 0 ? "PENDING_PAYMENT" : "FREE");
            registration.setCreatedAt(LocalDateTime.now(ROME));
        }

        if (request.getAllergensNote() != null && !request.getAllergensNote().trim().isEmpty()) {
            registration.setAllergensNote(request.getAllergensNote());
            registration.setAllergensConsent(true);
        }

        EventRegistration saved = registrationRepository.save(registration);
        if (saved.getUser() != null) {
            saved.getUser().getName();
            saved.getUser().getSurname();
            saved.getUser().getPhone();
        }
        if (saved.getEvent() != null) {
            saved.getEvent().getTitolo();
            saved.getEvent().getData();
            saved.getEvent().isRunClub();
            saved.getEvent().getLuogo();
        }
        saved.getTicketCode();
        // notifica via email l'amministratore DOPO il commit della transazione
        if (TransactionSynchronizationManager.isActualTransactionActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    try {
                        mailService.notifyEventRegistrationCreated(saved);
                    } catch (Exception ignored) {
                    }
                }
            });
        } else {
            mailService.notifyEventRegistrationCreated(saved);
        }
        return toResponse(saved);
    }

    // -----------------------------
    // UPDATE
    // -----------------------------
    @Transactional
    public EventRegistrationResponse assignTable(Long registrationId, String tableNumber) {
        EventRegistration reg = registrationRepository.findById(registrationId)
                .orElseThrow(() -> new ResourceNotFoundException("Registrazione non trovata con id " + registrationId));

        reg.setTableNumber(tableNumber);
        return toResponse(registrationRepository.save(reg));
    }

    // -----------------------------
    // DELETE
    // -----------------------------
    @Transactional
    public void unregister(Long eventId, Long userId) {
        delete(registrationRepository
                .findByEventIdAndUserId(eventId, userId)
                .orElseThrow(() -> new CornerPubException("Registrazione non trovata")));
    }

    /** Toglie una singola iscrizione: lo stesso cliente può averne più d'una su date diverse. */
    @Transactional
    public void deletePubRegistration(Long registrationId) {
        delete(registrationRepository.findById(registrationId)
                .filter(reg -> !reg.getEvent().isRunClub())
                .orElseThrow(() -> new ResourceNotFoundException("Iscrizione non trovata")));
    }

    private void delete(EventRegistration reg) {
        if (TransactionSynchronizationManager.isActualTransactionActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    try {
                        mailService.notifyEventRegistrationCancelled(reg);
                    } catch (Exception ignored) {
                    }
                }
            });
        } else {
            mailService.notifyEventRegistrationCancelled(reg);
        }
        registrationRepository.delete(reg);
    }

    @Transactional
    public void unregisterByPhone(Long eventId, String phone) {
        EventRegistration reg = registrationRepository
                .findByEventIdAndUser_Phone(eventId, phone)
                .orElseThrow(() -> new CornerPubException("Registrazione non trovata"));
        if (TransactionSynchronizationManager.isActualTransactionActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    try {
                        mailService.notifyEventRegistrationCancelled(reg);
                    } catch (Exception ignored) {
                    }
                }
            });
        } else {
            mailService.notifyEventRegistrationCancelled(reg);
        }
        registrationRepository.delete(reg);
    }

    @Transactional
    public void deleteByEventId(Long eventId) {
        registrationRepository.deleteByEventId(eventId);
    }

    // -----------------------------
    // READ
    // -----------------------------
    @Transactional(readOnly = true)
    public long getTotalePartecipantiByEventId(Long eventId) {
        return registrationRepository.findByEventId(eventId).stream()
                .filter(this::isActivePubOrRunClub)
                .filter(r -> !r.isSenzaMaglietta())
                .mapToLong(EventRegistration::getPartecipanti)
                .sum();
    }

    @Transactional(readOnly = true)
    public long countByEventId(Long eventId) {
        return registrationRepository.countByEventId(eventId);
    }

    /**
     * Iscritti ancora rilevanti per l'evento. Per eventi pub (anche ricorrenti
     * tipo All U Can Eat) nasconde le date già terminate così la lista si
     * "resetta" dopo la fine dell'occorrenza.
     */
    @Transactional
    public List<EventRegistrationResponse> getRegistrationsByEventId(Long eventId) {
        purgePastPubRegistrations();
        Event event = eventRepository.findById(eventId)
                .orElseThrow(() -> new CornerPubException("Evento non trovato"));
        List<EventRegistration> registrations = registrationRepository.findByEventId(eventId);
        if (!event.isRunClub()) {
            registrations = registrations.stream()
                    .filter(r -> !isPastPubOccurrence(r))
                    .collect(Collectors.toList());
        }
        long totaleIscritti = registrations.stream()
                .filter(r -> !r.isSenzaMaglietta())
                .mapToLong(EventRegistration::getPartecipanti).sum();
        return registrations.stream()
                .map(r -> toResponse(r, totaleIscritti))
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public List<EventRegistrationResponse> getRegistrationsByPhone(String phone) {
        List<EventRegistration> regs = registrationRepository.findByUser_Phone(phone).stream()
                .filter(this::isActivePubOrRunClub)
                .collect(Collectors.toList());
        long totaleIscritti = regs.stream().mapToLong(EventRegistration::getPartecipanti).sum();
        return regs.stream()
                .map(r -> toResponse(r, totaleIscritti))
                .collect(Collectors.toList());
    }

    @Transactional
    public List<EventRegistrationResponse> getAllRegistrations() {
        purgePastPubRegistrations();
        return registrationRepository.findAll().stream()
                .filter(this::isActivePubOrRunClub)
                .map(this::toResponse)
                .collect(Collectors.toList());
    }

    /**
     * Elimina le iscrizioni pub legate a date già finite (dopo le 23:00 Europe/Rome
     * del giorno dell'occorrenza, allineato a {@link RecurrenceSupport#upcoming}).
     * Non tocca il Run Club.
     *
     * @return numero di registrazioni eliminate
     */
    @Transactional
    public int purgePastPubRegistrations() {
        LocalDateTime now = LocalDateTime.now(ROME);
        LocalDate today = now.toLocalDate();
        List<EventRegistration> candidates = registrationRepository
                .findPubCandidatesForPastPurge(today, now);
        List<EventRegistration> past = candidates.stream()
                .filter(this::isPastPubOccurrence)
                .collect(Collectors.toList());
        if (past.isEmpty()) {
            return 0;
        }
        registrationRepository.deleteAll(past);
        registrationRepository.flush();
        return past.size();
    }

    @Transactional(readOnly = true)
    public boolean hasEventSameDay(String phone, LocalDate date, boolean runClub) {
        LocalDate day = date != null ? date : LocalDate.now(ROME);
        return registrationRepository.existsByPhoneAndEventDateAndRunClub(
                phone,
                day,
                runClub,
                day.atStartOfDay(),
                day.plusDays(1).atStartOfDay());
    }

    // -----------------------------
    // MAPPING / OCCURRENCE HELPERS
    // -----------------------------
    public EventRegistrationResponse toResponse(EventRegistration reg) {
        long totalePartecipanti = activePartecipantiFor(reg);
        return toResponse(reg, totalePartecipanti);
    }

    private long activePartecipantiFor(EventRegistration reg) {
        if (reg.getEvent() == null) {
            return reg.getPartecipanti();
        }
        Long eventId = reg.getEvent().getId();
        LocalDate occ = effectiveOccurrence(reg);
        if (!reg.getEvent().isRunClub() && occ != null) {
            return registrationRepository
                    .sumPartecipantiByEventIdAndOccurrenceDate(eventId, occ)
                    .orElse(0L);
        }
        return registrationRepository.findByEventId(eventId).stream()
                .filter(this::isActivePubOrRunClub)
                .filter(r -> !r.isSenzaMaglietta())
                .mapToLong(EventRegistration::getPartecipanti)
                .sum();
    }

    private EventRegistrationResponse toResponse(EventRegistration reg, long totalePartecipanti) {
        EventResponse eventResponse = reg.getEvent() != null
                ? new EventResponse(reg.getEvent(), totalePartecipanti)
                : null;

        UserResponse userResponse = reg.getUser() != null
                ? new UserResponse(reg.getUser())
                : null;

        EventRegistrationResponse resp = new EventRegistrationResponse(
                reg.getId(),
                reg.getCreatedAt(),
                eventResponse,
                userResponse,
                reg.getPartecipanti());
        resp.setNote(reg.getNote());
        resp.setTableNumber(reg.getTableNumber());
        resp.setAllergensNote(reg.getAllergensNote()); // 🔹 Mappa allergeni
        resp.setPrivacyPolicyVersion(reg.getPrivacyPolicyVersion()); // 🔹 Mappa privacy
        resp.setAttending(reg.getAttending());
        resp.setAttendanceRespondedAt(reg.getAttendanceRespondedAt());
        resp.setTicketCode(reg.getTicketCode());
        resp.setCheckedInAt(reg.getCheckedInAt());
        resp.setRulesAccepted(reg.getRulesAccepted());
        resp.setRulesVersion(reg.getRulesVersion());
        resp.setFitnessDeclared(reg.getFitnessDeclared());
        resp.setPhotoConsent(reg.getPhotoConsent());
        resp.setEmail(reg.getEmail());
        resp.setPaceCategory(reg.getPaceCategory());
        resp.setPaymentStatus(reg.getPaymentStatus());
        resp.setSenzaMaglietta(reg.isSenzaMaglietta());
        resp.setQuotaDovuta(reg.getEvent() == null ? 0 : reg.quotaDovuta());
        resp.setPaidAt(reg.getPaidAt());
        resp.setOccurrenceDate(reg.getOccurrenceDate());
        resp.setOccurrenceTime(reg.getOccurrenceTime());

        if (userResponse != null) {
            resp.setName(userResponse.getName());
            resp.setSurname(userResponse.getSurname());
            resp.setPhone(userResponse.getPhone());
        }

        return resp;
    }

    private boolean isActivePubOrRunClub(EventRegistration reg) {
        Event event = reg.getEvent();
        if (event != null && event.isRunClub()) {
            return true;
        }
        return !isPastPubOccurrence(reg);
    }

    /**
     * Un'occorrenza pub è terminata dopo le 23:00 (Europe/Rome) del giorno
     * di occurrence_date — stessa soglia usata da RecurrenceSupport.upcoming.
     */
    private boolean isPastPubOccurrence(EventRegistration reg) {
        Event event = reg.getEvent();
        if (event != null && event.isRunClub()) {
            return false;
        }
        LocalDateTime now = LocalDateTime.now(ROME);
        LocalDate occ = effectiveOccurrence(reg);
        if (occ != null) {
            return occ.atTime(LocalTime.of(23, 0)).isBefore(now);
        }
        if (event != null && event.getData() != null) {
            return event.getData().isBefore(now);
        }
        return false;
    }

    private LocalDate effectiveOccurrence(EventRegistration reg) {
        if (reg.getOccurrenceDate() != null) {
            return reg.getOccurrenceDate();
        }
        if (reg.getEvent() != null && reg.getEvent().getData() != null) {
            return reg.getEvent().getData().toLocalDate();
        }
        return null;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getAttendanceByToken(String token) {
        EventRegistration reg = registrationRepository.findByConfirmationToken(token)
                .orElseThrow(() -> new ResourceNotFoundException("Link di conferma non valido"));
        return attendancePayload(reg);
    }

    @Transactional
    public Map<String, Object> saveAttendance(String token, boolean attending) {
        EventRegistration reg = registrationRepository.findByConfirmationToken(token)
                .orElseThrow(() -> new ResourceNotFoundException("Link di conferma non valido"));
        reg.setAttending(attending);
        reg.setAttendanceRespondedAt(LocalDateTime.now());
        registrationRepository.save(reg);
        return attendancePayload(reg);
    }

    @Transactional
    public Map<String, Object> prepareAttendanceReminders(Long eventId, String testPhone) {
        Event event = eventRepository.findById(eventId)
                .orElseThrow(() -> new ResourceNotFoundException("Evento non trovato"));
        List<EventRegistration> regs = registrationRepository.findByEventId(eventId).stream()
                .filter(r -> event.isRunClub() || !isPastPubOccurrence(r))
                .collect(Collectors.toList());
        String wanted = normalizePhone(testPhone);
        if (wanted != null) {
            regs = regs.stream()
                    .filter(reg -> wanted.equals(normalizePhone(reg.getUser() != null ? reg.getUser().getPhone() : null)))
                    .collect(Collectors.toList());
        }
        List<Map<String, Object>> messages = new ArrayList<>();
        for (EventRegistration reg : regs) {
            if (reg.getConfirmationToken() == null || reg.getConfirmationToken().isBlank()) {
                reg.setConfirmationToken(UUID.randomUUID().toString().replace("-", ""));
                registrationRepository.save(reg);
            }
            String phone = reg.getUser() != null ? reg.getUser().getPhone() : "";
            String name = reg.getUser() != null ? safe(reg.getUser().getName()) : "ciao";
            String confirmUrl = publicBaseUrl + "/conferma-evento.html?t=" + reg.getConfirmationToken();
            String text = buildWhatsAppText(name, event, confirmUrl);
            messages.add(Map.of(
                    "registrationId", reg.getId(),
                    "name", name,
                    "phone", phone,
                    "waLink", whatsAppLink(phone, text),
                    "confirmUrl", confirmUrl
            ));
        }
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("eventId", event.getId());
        result.put("eventTitle", event.getTitolo());
        result.put("targeted", messages.size());
        result.put("testOnly", wanted != null);
        result.put("messages", messages);
        return result;
    }

    private Map<String, Object> attendancePayload(EventRegistration reg) {
        Event event = reg.getEvent();
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("name", reg.getUser() != null ? safe(reg.getUser().getName()) : "");
        payload.put("eventTitle", event != null ? event.getTitolo() : "Evento");
        payload.put("eventDate", event != null && event.getData() != null
                ? event.getData().format(DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm"))
                : "");
        payload.put("attending", reg.getAttending());
        return payload;
    }

    private String buildWhatsAppText(String name, Event event, String confirmUrl) {
        String when = event.getData() != null
                ? event.getData().format(DateTimeFormatter.ofPattern("dd/MM/yyyy"))
                : "11/09";
        return "Ciao " + name + ", siamo il Corner Pub.\n\n"
                + "Confermi la partecipazione all'evento \"" + event.getTitolo() + "\" del " + when + "?\n\n"
                + "Apri questo link e scegli Sì o No:\n"
                + confirmUrl + "\n\n"
                + "Grazie!";
    }

    private String whatsAppLink(String phone, String text) {
        String digits = digitsOnly(phone);
        if (digits.isEmpty()) {
            return "#";
        }
        if (!digits.startsWith("39")) {
            digits = "39" + digits;
        }
        return "https://wa.me/" + digits + "?text="
                + java.net.URLEncoder.encode(text, java.nio.charset.StandardCharsets.UTF_8);
    }

    private String normalizePhone(String phone) {
        String digits = digitsOnly(phone);
        if (digits.isEmpty()) {
            return null;
        }
        if (digits.startsWith("39") && digits.length() > 10) {
            digits = digits.substring(2);
        }
        return digits;
    }

    private String digitsOnly(String phone) {
        return phone == null ? "" : phone.replaceAll("[^0-9]", "");
    }

    private String safe(String value) {
        return value == null || value.isBlank() ? "" : value.trim();
    }

    private LocalDate resolveOccurrence(Event event, LocalDate requested) {
        if (requested != null) {
            return requested;
        }
        if (event.isRicorrente()) {
            List<LocalDate> upcoming = RecurrenceSupport.upcoming(event, 1);
            if (upcoming.isEmpty()) {
                throw new CornerPubException("Non ci sono date disponibili per questo evento");
            }
            return upcoming.get(0);
        }
        return event.getData().toLocalDate();
    }

    private LocalTime resolveTime(LocalDate occurrence, LocalTime requested) {
        if (requested == null) {
            throw new CornerPubException("Scegli l'orario in cui vuoi prenotarti");
        }
        LocalTime time = requested.withSecond(0).withNano(0);
        boolean slot = !time.isBefore(LocalTime.of(20, 0))
                && !time.isAfter(LocalTime.of(23, 0))
                && time.getMinute() % 30 == 0;
        if (!slot) {
            throw new CornerPubException("Orario non valido. Scegli un orario tra le 20:00 e le 23:00");
        }
        LocalDate today = LocalDate.now(ROME);
        LocalTime now = LocalTime.now(ROME);
        if (occurrence != null && occurrence.equals(today) && !time.isAfter(now)) {
            throw new CornerPubException("Quell'orario è già passato");
        }
        return time;
    }

    private void prepareRunClubRequest(EventRegistrationRequest request) {
        String name = request.getName() == null ? "" : request.getName().trim();
        String surname = request.getSurname() == null ? "" : request.getSurname().trim();
        String phone = request.getPhone() == null ? "" : request.getPhone().replaceAll("\\D", "");
        if (name.isBlank()) {
            throw new CornerPubException("Il nome è obbligatorio.");
        }
        if (surname.isBlank()) {
            throw new CornerPubException("Il cognome è obbligatorio.");
        }
        if (phone.length() < 8 || phone.length() > 15) {
            throw new CornerPubException("Inserisci un numero di telefono valido, solo cifre.");
        }
        if (!Boolean.TRUE.equals(request.getRulesAccepted())) {
            throw new CornerPubException("Per iscriverti devi accettare il regolamento del Corner Run Club.");
        }
        if (!Boolean.TRUE.equals(request.getFitnessDeclared())) {
            throw new CornerPubException(
                    "Per iscriverti devi dichiarare di essere in condizioni fisiche idonee alla corsa.");
        }
        String email = request.getEmail() == null ? "" : request.getEmail().trim().toLowerCase(java.util.Locale.ROOT);
        if (!email.matches("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$") || email.length() > 120) {
            throw new CornerPubException("Inserisci un'email valida.");
        }
        String pace = request.getPaceCategory() == null ? "" : request.getPaceCategory().trim();
        if (!java.util.List.of("Facile 6:00/km", "Medio 5:00/km", "Veloce 4:15/km").contains(pace)) {
            throw new CornerPubException("Seleziona la fascia di passo.");
        }
        request.setEmail(email);
        request.setPaceCategory(pace);
        if (request.getPartecipanti() > 1) {
            throw new CornerPubException(
                    "L'iscrizione al Run Club è nominativa: un pass per persona. Ogni runner si iscrive con i propri dati.");
        }
        String note = request.getNote() == null ? null : request.getNote().trim();
        if (note != null && note.length() > 250) {
            note = note.substring(0, 250);
        }
        request.setName(name);
        request.setSurname(surname);
        request.setPhone(phone);
        request.setNote(note == null || note.isEmpty() ? null : note);
        request.setPartecipanti(1);
    }

    private String newTicketCode() {
        for (int attempt = 0; attempt < 8; attempt++) {
            StringBuilder code = new StringBuilder("CRC-");
            for (int i = 0; i < 8; i++) {
                code.append(TICKET_ALPHABET.charAt(ThreadLocalRandom.current().nextInt(TICKET_ALPHABET.length())));
            }
            String value = code.toString();
            if (!registrationRepository.existsByTicketCode(value)) {
                return value;
            }
        }
        throw new CornerPubException("Impossibile generare il pass. Riprova tra poco.");
    }
}
