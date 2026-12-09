package com.corner.pub.service;

import com.corner.pub.dto.request.RunnerAuthRequest;
import com.corner.pub.dto.request.RunnerProfileRequest;
import com.corner.pub.dto.response.EventRegistrationResponse;
import com.corner.pub.dto.response.RunnerAccountResponse;
import com.corner.pub.exception.CornerPubException;
import com.corner.pub.model.EventRegistration;
import com.corner.pub.model.RunnerAccount;
import com.corner.pub.repository.EventRegistrationRepository;
import com.corner.pub.repository.RunnerAccountRepository;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestTemplate;

import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
public class RunnerAccountService {

    private static final ZoneId ROME = ZoneId.of("Europe/Rome");
    private static final int SESSION_DAYS = 60;

    private final RunnerAccountRepository accountRepository;
    private final EventRegistrationRepository registrationRepository;
    private final EventRegistrationService registrationService;
    private final RunClubTicketService ticketService;
    private final PasswordEncoder passwordEncoder;
    private final ObjectMapper objectMapper;
    private final RestTemplate restTemplate = new RestTemplate();
    private final String googleClientId;

    public RunnerAccountService(RunnerAccountRepository accountRepository,
                                EventRegistrationRepository registrationRepository,
                                EventRegistrationService registrationService,
                                RunClubTicketService ticketService,
                                PasswordEncoder passwordEncoder,
                                ObjectMapper objectMapper,
                                @Value("${google.oauth.client-id:}") String googleClientId) {
        this.accountRepository = accountRepository;
        this.registrationRepository = registrationRepository;
        this.registrationService = registrationService;
        this.ticketService = ticketService;
        this.passwordEncoder = passwordEncoder;
        this.objectMapper = objectMapper;
        this.googleClientId = googleClientId == null ? "" : googleClientId.trim();
    }

    public Map<String, Object> providers() {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("password", true);
        body.put("google", !googleClientId.isBlank());
        body.put("googleClientId", googleClientId.isBlank() ? null : googleClientId);
        return body;
    }

    /**
     * Durante l'iscrizione a un'uscita, se arriva una password crea (o aggiorna) l'account.
     * Non fallisce l'iscrizione se l'email è già registrata.
     */
    @Transactional
    public Map<String, Object> ensureFromRegistration(String email,
                                                      String password,
                                                      String name,
                                                      String surname,
                                                      String phone) {
        String normalized = normalizeEmail(email);
        if (normalized == null || password == null || password.isBlank()) {
            return null;
        }
        if (password.length() < 8) {
            throw new CornerPubException("La password dell'area personale deve avere almeno 8 caratteri.");
        }
        RunnerAccount account = accountRepository.findByEmailIgnoreCase(normalized).orElse(null);
        if (account == null) {
            RunnerAuthRequest request = new RunnerAuthRequest();
            request.setEmail(normalized);
            request.setPassword(password);
            request.setName(name);
            request.setSurname(surname);
            request.setPhone(phone);
            request.setPrivacyAccepted(true);
            return register(request);
        }
        if (account.getPasswordHash() == null || account.getPasswordHash().isBlank()) {
            account.setPasswordHash(passwordEncoder.encode(password));
        }
        if (blankToNull(name) != null) {
            account.setName(name.trim());
        }
        if (blankToNull(surname) != null) {
            account.setSurname(surname.trim());
        }
        String digitsPhone = digits(phone);
        if (digitsPhone != null) {
            account.setPhone(digitsPhone);
        }
        issueSession(account);
        return authBody(accountRepository.save(account));
    }

    @Transactional
    public Map<String, Object> register(RunnerAuthRequest request) {
        String email = normalizeEmail(request == null ? null : request.getEmail());
        String password = request == null ? null : request.getPassword();
        String name = blankToNull(request == null ? null : request.getName());
        String surname = blankToNull(request == null ? null : request.getSurname());
        String phone = digits(request == null ? null : request.getPhone());
        if (request == null || !Boolean.TRUE.equals(request.getPrivacyAccepted())) {
            throw new CornerPubException("Per registrarti accetta l'informativa privacy.");
        }
        if (email == null) {
            throw new CornerPubException("L'email è obbligatoria.");
        }
        if (password == null || password.length() < 8) {
            throw new CornerPubException("La password deve avere almeno 8 caratteri.");
        }
        if (name == null || surname == null) {
            throw new CornerPubException("Nome e cognome sono obbligatori.");
        }
        if (phone == null || phone.length() < 8) {
            throw new CornerPubException("Il telefono è obbligatorio.");
        }
        if (accountRepository.existsByEmailIgnoreCase(email)) {
            throw new CornerPubException("Esiste già un account con questa email. Accedi.");
        }
        RunnerAccount account = new RunnerAccount();
        account.setEmail(email);
        account.setPasswordHash(passwordEncoder.encode(password));
        account.setName(name);
        account.setSurname(surname);
        account.setPhone(phone);
        account.setCreatedAt(LocalDateTime.now(ROME));
        issueSession(account);
        return authBody(accountRepository.save(account));
    }

    @Transactional
    public Map<String, Object> login(RunnerAuthRequest request) {
        String email = normalizeEmail(request == null ? null : request.getEmail());
        String password = request == null ? null : request.getPassword();
        if (email == null || password == null || password.isBlank()) {
            throw new CornerPubException("Email e password sono obbligatorie.");
        }
        RunnerAccount account = accountRepository.findByEmailIgnoreCase(email)
                .orElseThrow(() -> new CornerPubException("Email o password non corretti."));
        if (account.getPasswordHash() == null || account.getPasswordHash().isBlank()
                || !passwordEncoder.matches(password, account.getPasswordHash())) {
            throw new CornerPubException("Email o password non corretti.");
        }
        issueSession(account);
        return authBody(accountRepository.save(account));
    }

    @Transactional
    public Map<String, Object> loginWithGoogle(RunnerAuthRequest request) {
        if (googleClientId.isBlank()) {
            throw new CornerPubException("Accesso Google non configurato.");
        }
        String credential = request == null ? null : request.getCredential();
        if (credential == null || credential.isBlank()) {
            throw new CornerPubException("Token Google mancante.");
        }
        JsonNode payload = verifyGoogleIdToken(credential);
        String sub = text(payload, "sub");
        String email = normalizeEmail(text(payload, "email"));
        String emailVerified = text(payload, "email_verified");
        if (sub == null || email == null) {
            throw new CornerPubException("Account Google non valido.");
        }
        if (emailVerified != null && !"true".equalsIgnoreCase(emailVerified)) {
            throw new CornerPubException("Verifica prima l'email del tuo account Google.");
        }
        String given = blankToNull(text(payload, "given_name"));
        String family = blankToNull(text(payload, "family_name"));
        String full = blankToNull(text(payload, "name"));
        if (given == null && full != null) {
            String[] parts = full.split("\\s+", 2);
            given = parts[0];
            if (parts.length > 1 && family == null) {
                family = parts[1];
            }
        }
        if (given == null) {
            given = "Runner";
        }
        if (family == null) {
            family = "Corner";
        }

        RunnerAccount account = accountRepository.findByGoogleSub(sub).orElse(null);
        if (account == null) {
            account = accountRepository.findByEmailIgnoreCase(email).orElse(null);
        }
        if (account == null) {
            if (!Boolean.TRUE.equals(request.getPrivacyAccepted())) {
                throw new CornerPubException("Per creare l'account con Google accetta prima l'informativa privacy.");
            }
            account = new RunnerAccount();
            account.setEmail(email);
            account.setName(given);
            account.setSurname(family);
            account.setCreatedAt(LocalDateTime.now(ROME));
        }
        account.setGoogleSub(sub);
        account.setEmail(email);
        if (account.getName() == null || account.getName().isBlank()) {
            account.setName(given);
        }
        if (account.getSurname() == null || account.getSurname().isBlank()) {
            account.setSurname(family);
        }
        issueSession(account);
        return authBody(accountRepository.save(account));
    }

    @Transactional
    public void logout(String token) {
        if (token == null || token.isBlank()) {
            return;
        }
        accountRepository.findBySessionToken(token).ifPresent(account -> {
            account.setSessionToken(null);
            account.setSessionExpiresAt(null);
            account.setUpdatedAt(LocalDateTime.now(ROME));
            accountRepository.save(account);
        });
    }

    @Transactional(readOnly = true)
    public RunnerAccount requireAccount(String token) {
        if (token == null || token.isBlank()) {
            throw new CornerPubException("Accedi all'area personale.");
        }
        RunnerAccount account = accountRepository.findBySessionToken(token.trim())
                .orElseThrow(() -> new CornerPubException("Sessione scaduta. Accedi di nuovo."));
        if (account.getSessionExpiresAt() == null
                || account.getSessionExpiresAt().isBefore(LocalDateTime.now(ROME))) {
            throw new CornerPubException("Sessione scaduta. Accedi di nuovo.");
        }
        return account;
    }

    @Transactional(readOnly = true)
    public RunnerAccountResponse me(String token) {
        return new RunnerAccountResponse(requireAccount(token));
    }

    @Transactional
    public RunnerAccountResponse updateProfile(String token, RunnerProfileRequest request) {
        RunnerAccount account = requireAccount(token);
        String name = blankToNull(request == null ? null : request.getName());
        String surname = blankToNull(request == null ? null : request.getSurname());
        String phone = digits(request == null ? null : request.getPhone());
        String password = request == null ? null : request.getPassword();
        if (name == null || surname == null) {
            throw new CornerPubException("Nome e cognome sono obbligatori.");
        }
        if (phone != null && phone.length() < 8) {
            throw new CornerPubException("Telefono non valido.");
        }
        account.setName(name);
        account.setSurname(surname);
        if (phone != null) {
            account.setPhone(phone);
        }
        if (password != null && !password.isBlank()) {
            if (password.length() < 8) {
                throw new CornerPubException("La password deve avere almeno 8 caratteri.");
            }
            account.setPasswordHash(passwordEncoder.encode(password));
        }
        account.setUpdatedAt(LocalDateTime.now(ROME));
        return new RunnerAccountResponse(accountRepository.save(account));
    }

    @Transactional(readOnly = true)
    public List<EventRegistrationResponse> history(String token) {
        RunnerAccount account = requireAccount(token);
        return registrationRepository.findRunClubHistory(account.getEmail(), account.getPhone()).stream()
                .map(registrationService::toResponse)
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public byte[] pdf(String token, Long registrationId) {
        EventRegistration registration = requireOwnedRegistration(token, registrationId);
        registration.getUser().getName();
        registration.getEvent().getTitolo();
        return ticketService.render(registration);
    }

    @Transactional(readOnly = true)
    public byte[] qrPng(String token, Long registrationId) {
        EventRegistration registration = requireOwnedRegistration(token, registrationId);
        try {
            return ticketService.qrPng(registration.getTicketCode());
        } catch (Exception ex) {
            throw new CornerPubException("Impossibile creare il QR.");
        }
    }

    private EventRegistration requireOwnedRegistration(String token, Long registrationId) {
        RunnerAccount account = requireAccount(token);
        EventRegistration registration = registrationRepository.findById(registrationId)
                .orElseThrow(() -> new CornerPubException("Iscrizione non trovata."));
        if (registration.getEvent() == null || !registration.getEvent().isRunClub()) {
            throw new CornerPubException("Iscrizione non trovata.");
        }
        if (!owns(account, registration)) {
            throw new CornerPubException("Non puoi scaricare questo pass.");
        }
        if (registration.getTicketCode() == null || registration.getTicketCode().isBlank()) {
            throw new CornerPubException("Pass non disponibile.");
        }
        return registration;
    }

    private boolean owns(RunnerAccount account, EventRegistration registration) {
        String email = normalizeEmail(registration.getEmail());
        String phone = registration.getUser() == null ? null : digits(registration.getUser().getPhone());
        boolean emailMatch = email != null && email.equalsIgnoreCase(account.getEmail());
        boolean phoneMatch = phone != null && account.getPhone() != null && phone.equals(digits(account.getPhone()));
        return emailMatch || phoneMatch;
    }

    private Map<String, Object> authBody(RunnerAccount account) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("token", account.getSessionToken());
        body.put("expiresAt", account.getSessionExpiresAt());
        body.put("account", new RunnerAccountResponse(account));
        return body;
    }

    private void issueSession(RunnerAccount account) {
        account.setSessionToken(UUID.randomUUID().toString().replace("-", "") + UUID.randomUUID().toString().replace("-", ""));
        account.setSessionExpiresAt(LocalDateTime.now(ROME).plusDays(SESSION_DAYS));
        account.setUpdatedAt(LocalDateTime.now(ROME));
    }

    private JsonNode verifyGoogleIdToken(String credential) {
        try {
            ResponseEntity<String> response = restTemplate.getForEntity(
                    "https://oauth2.googleapis.com/tokeninfo?id_token={token}",
                    String.class,
                    credential);
            if (!response.getStatusCode().is2xxSuccessful() || response.getBody() == null) {
                throw new CornerPubException("Accesso Google non riuscito.");
            }
            JsonNode node = objectMapper.readTree(response.getBody());
            String aud = text(node, "aud");
            if (aud == null || !aud.equals(googleClientId)) {
                throw new CornerPubException("Client Google non riconosciuto.");
            }
            return node;
        } catch (CornerPubException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new CornerPubException("Accesso Google non riuscito.");
        }
    }

    private String normalizeEmail(String email) {
        String value = blankToNull(email);
        return value == null ? null : value.toLowerCase(Locale.ROOT);
    }

    private String digits(String phone) {
        if (phone == null) {
            return null;
        }
        String value = phone.replaceAll("\\D", "");
        return value.isBlank() ? null : value;
    }

    private String blankToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private String text(JsonNode node, String field) {
        if (node == null || node.get(field) == null || node.get(field).isNull()) {
            return null;
        }
        String value = node.get(field).asText();
        return value == null || value.isBlank() ? null : value.trim();
    }
}
