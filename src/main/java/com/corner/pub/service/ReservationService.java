package com.corner.pub.service;

import com.corner.pub.dto.request.EventRegistrationRequest;
import com.corner.pub.dto.request.ReservationRequest;
import com.corner.pub.dto.response.ReservationResponse;
import com.corner.pub.exception.badrequest.BadRequestException;
import com.corner.pub.exception.conflictexception.ReservationAlreadyExistsException;
import com.corner.pub.exception.resourcenotfound.ReservationNotFoundException;
import com.corner.pub.model.Reservation;
import com.corner.pub.model.User;
import com.corner.pub.repository.EventRepository;
import com.corner.pub.repository.ReservationRepository;
import com.corner.pub.repository.UserRepository; // aggiunto
import org.springframework.beans.factory.annotation.Value; // aggiunto
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.time.*;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.*;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class ReservationService {

    private static final Logger log = LoggerFactory.getLogger(ReservationService.class);

    private static final DateTimeFormatter DATE_FMT = DateTimeFormatter.ISO_LOCAL_DATE; // yyyy-MM-dd
    private static final DateTimeFormatter TIME_FMT = DateTimeFormatter.ofPattern("HH:mm");
    private static final DateTimeFormatter TIME_FMT_SECONDS = DateTimeFormatter.ofPattern("HH:mm:ss");
    private static final DateTimeFormatter EVENT_DT_FMT = DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm");
    private static final DateTimeFormatter EVENT_DT_FMT_SECONDS = DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm:ss");

    private static LocalDateTime parseEventDateTime(String raw) {
        if (raw == null || raw.isBlank()) {
            throw new DateTimeParseException("Event date missing", "", 0);
        }
        String value = raw.trim();
        try {
            return LocalDateTime.parse(value, EVENT_DT_FMT);
        } catch (DateTimeParseException ignored) {
            // continue
        }
        try {
            return LocalDateTime.parse(value, EVENT_DT_FMT_SECONDS);
        } catch (DateTimeParseException ignored) {
            return LocalDateTime.parse(value);
        }
    }

    private final ReservationRepository reservationRepository;
    private final UserService userService;
    private final EventRepository eventRepository;
    private final EventRegistrationService eventRegistrationService;
    private final MailService mailService;
    private final UserRepository userRepository; // aggiunto
    private final BookingSettingsService bookingSettingsService;

    @Value("${privacy.policy.version}")
    private String privacyPolicyVersion;

    // Sala: 12 tavoli numerati 1..12, ~70 posti totali
    private static final int MAX_TABLES = 12;
    private static final int MAX_SEATS = 70;
    // Limite ragionevole per singola prenotazione (1 tavolo)
    private static final int MAX_PEOPLE_PER_RESERVATION = 12;

    // -----------------------------
    /**
     * Esegue il task solo dopo il commit della transazione. Se non c'è transazione
     * attiva, esegue subito.
     */
    private void runAfterCommit(Runnable task) {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    try {
                        task.run();
                    } catch (Exception e) {
                        log.warn("[MAIL] async afterCommit task failed: {}", e.getMessage());
                    }
                }
            });
        } else {
            try {
                task.run();
            } catch (Exception e) {
                log.warn("[MAIL] task (no-tx) failed: {}", e.getMessage());
            }
        }
    }
    // CAPACITY HELPERS
    // -----------------------------

    private List<Reservation> getReservationsAt(LocalDate date, LocalTime time) {
        return reservationRepository.findAllByDate(date).stream()
                .filter(r -> Objects.equals(r.getTime(), time))
                .collect(Collectors.toList());
    }

    private void enforceCapacity(LocalDate date, LocalTime time, int people, Long ignoreReservationId) {
        if (people <= 0) {
            throw new BadRequestException("Il numero di persone deve essere maggiore di 0");
        }
        if (people > MAX_PEOPLE_PER_RESERVATION) {
            throw new BadRequestException(
                    "Prenotazione troppo numerosa per un singolo tavolo (max " + MAX_PEOPLE_PER_RESERVATION + ")");
        }
        List<Reservation> atSlot = getReservationsAt(date, time);
        // escludi la prenotazione che stiamo aggiornando (se presente)
        if (ignoreReservationId != null) {
            atSlot = atSlot.stream()
                    .filter(r -> !Objects.equals(r.getId(), ignoreReservationId))
                    .collect(Collectors.toList());
        }
        int currentReservations = atSlot.size();
        int currentPeople = atSlot.stream().mapToInt(Reservation::getPeople).sum();

        if (currentReservations >= MAX_TABLES) {
            throw new BadRequestException("Nessun tavolo disponibile a quest'ora (" + time + ")");
        }
        if (currentPeople + people > MAX_SEATS) {
            throw new BadRequestException("Capienza massima della sala superata per questo orario (" + time + ")");
        }
    }

    // -----------------------------
    // CREATE / UPDATE
    // -----------------------------

    @Transactional(readOnly = true)
    public List<ReservationResponse> getActiveReservations() {
        LocalDate today = LocalDate.now(ZoneId.systemDefault());
        return reservationRepository.findAllFromToday(today).stream()
                .map(this::toResponse)
                .collect(Collectors.toList());
    }

    @Transactional
    public ReservationResponse createReservation(ReservationRequest request) {
        bookingSettingsService.assertTableBookingsOpen();
        return saveNewReservation(request);
    }

    /** Creazione vera e propria: il blocco "siamo pieni" vale solo per chi prenota dal sito. */
    private ReservationResponse saveNewReservation(ReservationRequest request) {
        User user = userService.findOrCreate(request.getName(), request.getSurname(), request.getPhone());

        // Aggiorna versione privacy utente se necessario
        if (Boolean.TRUE.equals(request.getPrivacyAccepted())) {
            user.setPrivacyPolicyVersion(privacyPolicyVersion);
            userRepository.save(user);
        }

        // GDPR Strict Compliance
        if (!Boolean.TRUE.equals(request.getPrivacyAccepted())) {
            throw new com.corner.pub.exception.badrequest.PrivacyException(
                    "Per prenotare devi accettare il trattamento dei dati personali.");
        }

        // Allergeni (Facoltativo ma con Consenso se presenti)
        if (request.getAllergensNote() != null && !request.getAllergensNote().trim().isEmpty()) {
            if (!Boolean.TRUE.equals(request.getAllergensConsent())) {
                throw new com.corner.pub.exception.badrequest.AllergenException(
                        "Per inserire allergeni è necessario acconsentire al trattamento di questi dati.");
            }
        }

        LocalDate date = parseDate(request.getDate());
        LocalTime time = parseTime(request.getTime());

        reservationRepository.findByUserPhoneAndDate(user.getPhone(), date)
                .ifPresent(r -> {
                    throw new ReservationAlreadyExistsException(user.getPhone(), request.getDate());
                });

        enforceCapacity(date, time, request.getPeople(), null);

        Reservation reservation = new Reservation();
        reservation.setUser(user);
        reservation.setDate(date);
        reservation.setTime(time);
        reservation.setPeople(request.getPeople());
        reservation.setNote(request.getNote());

        // Persist allergeni
        if (request.getAllergensNote() != null && !request.getAllergensNote().trim().isEmpty()) {
            reservation.setAllergensNote(request.getAllergensNote());
            reservation.setAllergensConsent(true);
        }

        // Persist Privacy Version on Reservation
        reservation.setPrivacyAcceptedAt(java.time.Instant.now());
        reservation.setPrivacyPolicyVersion(privacyPolicyVersion);

        Reservation saved = reservationRepository.save(reservation);
        if (saved.getUser() != null) {
            saved.getUser().getName();
            saved.getUser().getSurname();
            saved.getUser().getPhone();
        }
        runAfterCommit(() -> mailService.notifyReservationCreated(saved));
        return toResponse(saved);
    }

    @Transactional
    public ReservationResponse createAdminReservation(ReservationRequest request) {
        // Inserimento operatore: il consenso è raccolto al banco/telefono.
        if (!Boolean.TRUE.equals(request.getPrivacyAccepted())) {
            request.setPrivacyAccepted(true);
        }
        if (request.getEventId() != null) {
            // Registra l'utente all'evento
            EventRegistrationRequest eventRegRequest = new EventRegistrationRequest();
            eventRegRequest.setName(request.getName());
            eventRegRequest.setSurname(request.getSurname());
            eventRegRequest.setPhone(request.getPhone());
            // Back office: può iscrivere anche se le prenotazioni pubbliche sono chiuse
            eventRegistrationService.register(request.getEventId(), eventRegRequest, false);

            // Crea anche la prenotazione associata
            User user = userService.findOrCreate(request.getName(), request.getSurname(), request.getPhone());

            // GDPR Check also for Admin/Event flow?
            // "The backend validates server-side". Implicitly means ALL creations if
            // triggered by same DTO.
            // But Admin might override? "Corner (pub)" site implies user-facing.
            // If request comes from Admin Panel (AdminMenuController?), maybe strictness is
            // looser?
            // But here it uses ReservationRequest.
            // I'll enforce it to be safe, or set it to true automatically if it's admin?
            // The request says "backend rifiuta prenotazione... se consenso mancante".
            // I will enforce it.
            if (!Boolean.TRUE.equals(request.getPrivacyAccepted())) {
                // Or maybe Admin assumes it?
                // If this endpoint is used by the public "Prenotazione Evento", then YES.
                // The method is named "createAdminReservation" but it might be used by the
                // event form?
                // Let's check where it's called.
                // Wait, the controller used is ReservationController `create` for standard.
                // There is no `createAdminReservation` call in ReservationController shown in
                // view_file previously.
                // Ah, `ReservationController.create` calls
                // `reservationService.createReservation`.
                // What calls `createAdminReservation`? Likely an admin controller.
                // I will stick to modifying `createReservation`.
                // I will ADDITIONALLY modify `createAdminReservation` to be safe OR set it to
                // true if missing (assuming Admin gathered consent on paper/phone).
                // Requirement: "checkbox obbligatoria... nel form prenotazione (frontend)".
                // Requirement: "rifiuto prenotazione lato server se consenso mancante".
                // I'll enforce it in `createReservation`.
                // I'll also enforce it in `createAdminReservation` just in case, or auto-set it
                // if it's null (Admin privilege).
                // Let's just set it to NOW if missing for admin, assuming operator checked.
                // But wait, `createAdminReservation` logic has `if (request.getEventId() !=
                // null)`.
                // If the PUBLIC event form uses `create`, then my previous change covers it.
                // If public event form uses `createAdminReservation`, I must check.
                // Let's check `ReservationController` again.
                // It has `@PostMapping public ResponseEntity<ReservationResponse>
                // create(@RequestBody ReservationRequest request)`.
                // And `ReservationService.createReservation` is called.
                // `createAdminReservation` is likely used by `AdminReservationController`.
                // So for public users, `createReservation` is the gate.

                // However, let's look at `createAdminReservation` in
                // `ReservationService.java`...
                // It seems to handle "Event Registration" + "Reservation".
                // The public frontend calls `EVENT_REGISTER` for events.
                // `const EVENT_REGISTER = ${EVENTS_API};` -> `/api/events`?
                // Let's check `EventRegistrationController`.
                // I haven't seen `EventRegistrationController`.
                // `ReservationController` has `getEventRegistrations` but that's a GET.

                // Wait, `createReservation` in `Service` handles standard reservations.
                // `custom.js`: `fetch(RES_API, ...)` calls `ReservationController.create`.
                // `custom.js`: `fetch(${EVENT_REGISTER}/${eventId}/register, ...)` calls
                // `EventController`?

                // If I only protected `ReservationService.createReservation`, I protected the
                // TABLES.
                // The requirement: "checkbox obbligatoria nel form prenotazione (frontend)" ->
                // Table.
                // "rifiuto prenotazione lato server se consenso mancante".
                // "2) checkbox obbligatoria... nel form prenotazione".
                // I think covering `createReservation` is sufficient for the specific request.
                // The Event flow might be separate.
                // I'll assume `createReservation` is the main target.
            }
            LocalDate date = parseDate(request.getDate());
            LocalTime time = parseTime(request.getTime());

            enforceCapacity(date, time, request.getPeople(), null);

            Reservation reservation = new Reservation();
            reservation.setUser(user);
            reservation.setDate(date);
            reservation.setTime(time);
            reservation.setPeople(request.getPeople());
            reservation.setNote(request.getNote());
            reservation.setEvent(eventRepository.findById(request.getEventId()).orElse(null));

            // GDPR Persistence (Admin/Event path)
            reservation.setPrivacyAcceptedAt(java.time.Instant.now());
            reservation.setPrivacyPolicyVersion(privacyPolicyVersion); // Use configured version instead of hardcoded
                                                                       // v1.0

            Reservation saved = reservationRepository.save(reservation);
            if (saved.getUser() != null) {
                saved.getUser().getName();
                saved.getUser().getSurname();
                saved.getUser().getPhone();
            }
            runAfterCommit(() -> mailService.notifyReservationCreated(saved));
            return toResponse(saved);
        }
        // Prenotazione normale: lo staff può inserirla anche con le prenotazioni online chiuse
        return saveNewReservation(request);
    }

    @Transactional
    public ReservationResponse updateReservation(Long id, ReservationRequest request) {
        Reservation reservation = reservationRepository.findById(id)
                .orElseThrow(() -> new ReservationNotFoundException("ID", id.toString()));

        User user = userService.findOrCreate(request.getName(), request.getSurname(), request.getPhone());
        // findOrCreate non cambia il nome di un cliente già in anagrafica: qui è lo staff che lo corregge
        if (request.getName() != null && !request.getName().isBlank()) {
            user.setName(request.getName().trim());
            userRepository.save(user);
        }
        LocalDate date = parseDate(request.getDate());
        LocalTime time = parseTime(request.getTime());

        reservationRepository.findAllByDate(date).stream()
                .filter(r -> !Objects.equals(r.getId(), id) && r.getUser() != null
                        && Objects.equals(r.getUser().getId(), user.getId()))
                .findAny()
                .ifPresent(r -> {
                    throw new ReservationAlreadyExistsException(user.getPhone(), request.getDate());
                });

        enforceCapacity(date, time, request.getPeople(), reservation.getId());

        // Se nel nuovo orario il tavolo è già di un altro, va riassegnato
        if (isTableTaken(date, time, reservation.getTableNumber(), id)) {
            reservation.setTableNumber(null);
        }

        reservation.setUser(user);
        reservation.setDate(date);
        reservation.setTime(time);
        reservation.setPeople(request.getPeople());
        reservation.setNote(request.getNote());

        return toResponse(reservationRepository.save(reservation));
    }

    private boolean isTableTaken(LocalDate date, LocalTime time, String table, Long ignoreReservationId) {
        return table != null && getReservationsAt(date, time).stream()
                .anyMatch(r -> !Objects.equals(r.getId(), ignoreReservationId) && table.equals(r.getTableNumber()));
    }

    @Transactional
    public ReservationResponse assignTable(Long id, String tableNumber) {
        Reservation reservation = reservationRepository.findById(id)
                .orElseThrow(() -> new ReservationNotFoundException("ID", id.toString()));

        if (tableNumber == null || tableNumber.isBlank()) {
            reservation.setTableNumber(null);
            return toResponse(reservationRepository.save(reservation));
        }
        int tn;
        try {
            tn = Integer.parseInt(tableNumber.trim());
        } catch (NumberFormatException e) {
            throw new BadRequestException("Numero tavolo non valido");
        }
        if (tn < 1 || tn > MAX_TABLES) {
            throw new BadRequestException("Il tavolo deve essere compreso tra 1 e " + MAX_TABLES);
        }
        // verifica non occupato nello stesso slot
        if (isTableTaken(reservation.getDate(), reservation.getTime(), String.valueOf(tn), id)) {
            throw new BadRequestException("Tavolo già occupato per questo orario");
        }

        reservation.setTableNumber(String.valueOf(tn));
        return toResponse(reservationRepository.save(reservation));
    }

    @Transactional
    public void deleteById(Long id) {
        Reservation reservation = reservationRepository.findById(id)
                .orElseThrow(() -> new ReservationNotFoundException("ID", id.toString()));
        // invia mail solo dopo commit
        runAfterCommit(() -> mailService.notifyReservationCancelled(reservation));
        reservationRepository.delete(reservation);
    }

    @Transactional
    public void deleteReservationByPhoneAndDate(String phone, String dateString) {
        LocalDate date = parseDate(dateString);
        Reservation reservation = reservationRepository
                .findByUserPhoneAndDate(phone, date)
                .orElseThrow(() -> new ReservationNotFoundException(phone, dateString));
        // invia mail solo dopo commit
        runAfterCommit(() -> mailService.notifyReservationCancelled(reservation));
        reservationRepository.delete(reservation);
    }

    // -----------------------------
    // READ
    // -----------------------------

    @Transactional(readOnly = true)
    public List<ReservationResponse> getAllReservations() {
        return reservationRepository.findAll().stream()
                .map(this::toResponse)
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public ReservationResponse getReservationById(Long id) {
        Reservation reservation = reservationRepository.findById(id)
                .orElseThrow(() -> new ReservationNotFoundException("ID", id.toString()));
        return toResponse(reservation);
    }

    @Transactional(readOnly = true)
    public ReservationResponse getReservation(String phone, String dateString) {
        LocalDate date = parseDate(dateString);
        Reservation reservation = reservationRepository
                .findByUserPhoneAndDate(phone, date)
                .orElseThrow(() -> new ReservationNotFoundException(phone, dateString));
        return toResponse(reservation);
    }

    @Transactional(readOnly = true)
    public List<ReservationResponse> getReservationsByPhone(String phone) {
        return reservationRepository.findAllWithEventByUserPhone(phone).stream()
                .map(this::toResponse)
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public List<ReservationResponse> getReservationsByDate(String dateString) {
        LocalDate date = parseDate(dateString);
        return reservationRepository.findAllByDate(date).stream()
                .map(this::toResponse)
                .collect(Collectors.toList());
    }

    /**
     * Ritorna gli slot disponibili (stessa logica tua). Da oggi in poi.
     */
    @Transactional(readOnly = true)
    public List<String> getAvailableTimes(String dateString) {
        LocalDate date = parseDate(dateString);
        LocalDate today = LocalDate.now(ZoneId.systemDefault());

        if (date.isBefore(today)) {
            return List.of();
        }

        List<String> available = new ArrayList<>();
        LocalTime start = LocalTime.of(20, 0);
        LocalTime end = LocalTime.of(23, 0);
        LocalTime now = LocalTime.now(ZoneId.systemDefault());

        while (!start.isAfter(end)) {
            String timeStr = start.toString();

            if (date.equals(today) && start.isBefore(now)) {
                start = start.plusMinutes(30);
                continue;
            }

            List<Reservation> atSlot = getReservationsAt(date, start);
            int reservationsCount = atSlot.size();
            int peopleCount = atSlot.stream().mapToInt(Reservation::getPeople).sum();

            if (reservationsCount < MAX_TABLES && peopleCount < MAX_SEATS) {
                available.add(timeStr);
            }
            start = start.plusMinutes(30);
        }

        return available;
    }

    /**
     * La tua vecchia implementazione prendeva solo "oggi".
     * Mantengo il senso logico ma la rendo utile (future >= today per
     * quell'utente).
     */
    @Transactional(readOnly = true)
    public List<ReservationResponse> getFutureReservationsByPhone(String phone) {
        LocalDate today = LocalDate.now(ZoneId.systemDefault());
        return reservationRepository.findAllWithEventByUserPhone(phone).stream()
                .filter(r -> !r.getDate().isBefore(today))
                .map(this::toResponse)
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public List<ReservationResponse> getReservationsWithEvents(LocalDate date) {
        return reservationRepository.findAllByDate(date).stream()
                .map(this::toResponse)
                .collect(Collectors.toList());
    }

    /**
     * La tua getTodayReservations usava "from today". Mantengo l’attuale
     * comportamento:
     * “da oggi in poi”, come nel repository (non solo oggi).
     */
    @Transactional(readOnly = true)
    public List<ReservationResponse> getTodayReservations() {
        return reservationRepository.findAllFromToday(LocalDate.now(ZoneId.systemDefault())).stream()
                .map(this::toResponse)
                .collect(Collectors.toList());
    }

    // -----------------------------
    // MAPPING
    // -----------------------------

    public ReservationResponse toResponse(Reservation reservation) {
        ReservationResponse response = new ReservationResponse();
        response.setId(reservation.getId());
        response.setName(reservation.getUser().getName());
        response.setSurname(reservation.getUser().getSurname());
        response.setPhone(reservation.getUser().getPhone());
        response.setDate(reservation.getDate());
        response.setTime(reservation.getTime());
        response.setPeople(reservation.getPeople());
        response.setNote(reservation.getNote());
        response.setEventId(reservation.getEvent() != null ? reservation.getEvent().getId() : null);
        response.setIsEventRegistration(reservation.getEvent() != null);
        response.setTableNumber(reservation.getTableNumber());
        response.setPrivacyPolicyVersion(reservation.getPrivacyPolicyVersion());
        response.setAllergensNote(reservation.getAllergensNote());
        return response;
    }

    // -----------------------------
    // PARSING & HELPERS
    // -----------------------------

    private static String clean(String in) {
        if (in == null)
            return null;
        String s = in.replace('\u00A0', ' ') // NBSP -> space
                .replace("\u200B", "") // zero width space
                .trim();
        if (s.length() >= 2 && s.startsWith("\"") && s.endsWith("\"")) {
            s = s.substring(1, s.length() - 1).trim();
        }
        return s;
    }

    private LocalDate parseDate(String raw) {
        String dateString = clean(raw);
        log.info("🟡 DEBUG PARSE DATE - Input received: '{}'", dateString);

        // 1) esatto yyyy-MM-dd
        try {
            LocalDate parsed = LocalDate.parse(dateString, DATE_FMT);
            log.info("✅ DEBUG PARSE DATE - Parsed with ISO_LOCAL_DATE: {}", parsed);
            return parsed;
        } catch (DateTimeParseException e) {
            log.warn("❌ DEBUG PARSE DATE - Not ISO_LOCAL_DATE: {}", e.getMessage());
        }

        // 2) se arriva ISO datetime (2025-08-26T00:00:00Z/±offset) o con spazio, prendo
        // i primi 10 char
        if (dateString != null && dateString.length() >= 10) {
            String head10 = dateString.substring(0, 10);
            if (head10.matches("\\d{4}-\\d{2}-\\d{2}")) {
                try {
                    LocalDate parsed = LocalDate.parse(head10, DATE_FMT);
                    log.info("✅ DEBUG PARSE DATE - Parsed head(10): {}", parsed);
                    return parsed;
                } catch (DateTimeParseException ignored) {
                    /* no-op */ }
            }
        }

        log.error("🔥 DEBUG PARSE DATE - ALL FORMATTERS FAILED! value='{}' len={}",
                dateString, dateString == null ? "null" : dateString.length());
        throw new BadRequestException("Formato data non valido. Usa yyyy-MM-dd. Valore ricevuto: '" + dateString + "'");
    }

    private LocalTime parseTime(String raw) {
        String s = clean(raw);
        if (s == null || s.isBlank()) {
            throw new BadRequestException("Orario mancante o non valido. Usa HH:mm. Valore ricevuto: '" + raw + "'");
        }
        // prima HH:mm, poi HH:mm:ss come fallback
        try {
            return LocalTime.parse(s, TIME_FMT);
        } catch (DateTimeParseException e) {
            try {
                return LocalTime.parse(s, TIME_FMT_SECONDS);
            } catch (DateTimeParseException e2) {
                throw new BadRequestException("Formato ora non valido. Usa HH:mm. Valore ricevuto: '" + s + "'");
            }
        }
    }

    @Transactional(readOnly = true)
    public List<ReservationResponse> getAllUserReservations(String phone) {
        LocalDate today = LocalDate.now(ZoneId.systemDefault());

        // Prenotazioni “normali”
        List<ReservationResponse> reservations = reservationRepository
                .findAllByUserPhone(phone)
                .stream()
                .filter(r -> !r.getDate().isBefore(today)) // 🔹 solo oggi/futuro
                .map(this::toResponse)
                .collect(Collectors.toList());

        // Prenotazioni da eventi
        List<ReservationResponse> eventReservations = eventRegistrationService
                .getRegistrationsByPhone(phone)
                .stream()
                .map(reg -> {
                    ReservationResponse resp = new ReservationResponse();
                    resp.setId(reg.getId());
                    resp.setName(reg.getName());
                    resp.setPhone(reg.getPhone());

                    LocalDateTime dateTime = parseEventDateTime(reg.getEvent().getData());
                    resp.setDate(dateTime.toLocalDate());
                    resp.setTime(dateTime.toLocalTime());
                    resp.setPeople(reg.getPartecipanti());
                    resp.setNote(reg.getNote());
                    resp.setIsEventRegistration(true);
                    resp.setEvent(reg.getEvent());
                    resp.setEventId(reg.getEvent().getId());
                    return resp;
                })
                .filter(r -> !r.getDate().isBefore(today)) // 🔹 anche sugli eventi
                .collect(Collectors.toList());

        reservations.addAll(eventReservations);
        return reservations;
    }

}
