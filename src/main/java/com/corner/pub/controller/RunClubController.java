package com.corner.pub.controller;

import com.corner.pub.dto.request.EventRegistrationRequest;
import com.corner.pub.dto.response.EventRegistrationResponse;
import com.corner.pub.dto.response.EventResponse;
import com.corner.pub.exception.CornerPubException;
import com.corner.pub.service.EventRegistrationService;
import com.corner.pub.service.RunClubService;
import com.corner.pub.service.RunClubSponsorService;
import com.corner.pub.service.RunnerAccountService;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/run-club")
public class RunClubController {

    private final RunClubService runClubService;
    private final EventRegistrationService registrationService;
    private final RunClubSponsorService sponsorService;
    private final RunnerAccountService runnerAccountService;

    public RunClubController(RunClubService runClubService,
                             EventRegistrationService registrationService,
                             RunClubSponsorService sponsorService,
                             RunnerAccountService runnerAccountService) {
        this.runClubService = runClubService;
        this.registrationService = registrationService;
        this.sponsorService = sponsorService;
        this.runnerAccountService = runnerAccountService;
    }

    @GetMapping("/sponsors")
    public ResponseEntity<?> sponsors() {
        return ResponseEntity.ok(sponsorService.list());
    }

    @GetMapping("/events")
    public List<EventResponse> events() {
        return runClubService.listPublic();
    }

    @PostMapping("/events/{eventId}/register")
    public ResponseEntity<?> register(@PathVariable Long eventId,
                                      @RequestBody EventRegistrationRequest request,
                                      HttpServletRequest httpRequest,
                                      HttpServletResponse response) {
        try {
            EventRegistrationResponse registration = registrationService.register(eventId, request);
            Map<String, Object> body = new LinkedHashMap<>();
            body.put("id", registration.getId());
            body.put("ticketCode", registration.getTicketCode());
            body.put("name", registration.getName());
            body.put("surname", registration.getSurname());
            body.put("email", registration.getEmail());
            body.put("phone", registration.getPhone());
            body.put("paceCategory", registration.getPaceCategory());
            body.put("paymentStatus", registration.getPaymentStatus());
            body.put("event", registration.getEvent());
            if (request.getPassword() != null && !request.getPassword().isBlank()) {
                Map<String, Object> account = runnerAccountService.ensureFromRegistration(
                        request.getEmail(),
                        request.getPassword(),
                        request.getName(),
                        request.getSurname(),
                        request.getPhone());
                if (account != null) {
                    body.put("accountToken", account.get("token"));
                    body.put("account", account.get("account"));
                    Cookie cookie = new Cookie(RunClubAuthController.COOKIE, String.valueOf(account.get("token")));
                    cookie.setHttpOnly(true);
                    cookie.setPath("/");
                    cookie.setMaxAge(60 * 60 * 24 * 60);
                    boolean https = httpRequest.isSecure()
                            || "https".equalsIgnoreCase(httpRequest.getHeader("X-Forwarded-Proto"));
                    cookie.setSecure(https);
                    response.addCookie(cookie);
                }
            }
            return ResponseEntity.ok(body);
        } catch (CornerPubException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }

    @PostMapping("/tickets/recover")
    public ResponseEntity<?> recover(@RequestBody Map<String, Object> body) {
        try {
            Long eventId = body.get("eventId") == null ? null : Long.valueOf(String.valueOf(body.get("eventId")));
            String phone = body.get("phone") == null ? "" : String.valueOf(body.get("phone"));
            if (eventId == null) {
                return ResponseEntity.badRequest().body(Map.of("error", "Scegli l'uscita."));
            }
            return ResponseEntity.ok(runClubService.recover(eventId, phone));
        } catch (CornerPubException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        } catch (NumberFormatException e) {
            return ResponseEntity.badRequest().body(Map.of("error", "Uscita non valida."));
        }
    }

    @GetMapping("/tickets/{code}/pdf")
    public ResponseEntity<?> pdf(@PathVariable String code) {
        try {
            byte[] bytes = runClubService.pdf(code);
            String safe = code.replaceAll("[^A-Za-z0-9-]", "");
            return ResponseEntity.ok()
                    .contentType(MediaType.APPLICATION_PDF)
                    .cacheControl(CacheControl.noStore())
                    .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"corner-run-club-" + safe + ".pdf\"")
                    .body(bytes);
        } catch (CornerPubException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }
}
