package com.corner.pub.controller;

import com.corner.pub.dto.request.RunnerAuthRequest;
import com.corner.pub.dto.request.RunnerProfileRequest;
import com.corner.pub.exception.CornerPubException;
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
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
@RequestMapping("/api/run-club")
public class RunClubAuthController {

    public static final String COOKIE = "crc_runner";

    private final RunnerAccountService runnerAccountService;

    public RunClubAuthController(RunnerAccountService runnerAccountService) {
        this.runnerAccountService = runnerAccountService;
    }

    @GetMapping("/auth/providers")
    public ResponseEntity<?> providers() {
        return ResponseEntity.ok(runnerAccountService.providers());
    }

    @PostMapping("/auth/register")
    public ResponseEntity<?> register(@RequestBody RunnerAuthRequest request,
                                      HttpServletRequest httpRequest,
                                      HttpServletResponse response) {
        try {
            Map<String, Object> body = runnerAccountService.register(request);
            writeCookie(httpRequest, response, String.valueOf(body.get("token")));
            return ResponseEntity.ok(body);
        } catch (CornerPubException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }

    @PostMapping("/auth/login")
    public ResponseEntity<?> login(@RequestBody RunnerAuthRequest request,
                                   HttpServletRequest httpRequest,
                                   HttpServletResponse response) {
        try {
            Map<String, Object> body = runnerAccountService.login(request);
            writeCookie(httpRequest, response, String.valueOf(body.get("token")));
            return ResponseEntity.ok(body);
        } catch (CornerPubException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }

    @PostMapping("/auth/google")
    public ResponseEntity<?> google(@RequestBody RunnerAuthRequest request,
                                    HttpServletRequest httpRequest,
                                    HttpServletResponse response) {
        try {
            Map<String, Object> body = runnerAccountService.loginWithGoogle(request);
            writeCookie(httpRequest, response, String.valueOf(body.get("token")));
            return ResponseEntity.ok(body);
        } catch (CornerPubException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }

    @PostMapping("/auth/logout")
    public ResponseEntity<?> logout(HttpServletRequest request, HttpServletResponse response) {
        runnerAccountService.logout(tokenFrom(request));
        clearCookie(request, response);
        return ResponseEntity.ok(Map.of("ok", true));
    }

    @GetMapping("/me")
    public ResponseEntity<?> me(HttpServletRequest request) {
        try {
            return ResponseEntity.ok(runnerAccountService.me(tokenFrom(request)));
        } catch (CornerPubException e) {
            return ResponseEntity.status(401).body(Map.of("error", e.getMessage()));
        }
    }

    @PutMapping("/me")
    public ResponseEntity<?> updateMe(@RequestBody RunnerProfileRequest body, HttpServletRequest request) {
        try {
            return ResponseEntity.ok(runnerAccountService.updateProfile(tokenFrom(request), body));
        } catch (CornerPubException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }

    @GetMapping("/me/runs")
    public ResponseEntity<?> runs(HttpServletRequest request) {
        try {
            return ResponseEntity.ok(runnerAccountService.history(tokenFrom(request)));
        } catch (CornerPubException e) {
            return ResponseEntity.status(401).body(Map.of("error", e.getMessage()));
        }
    }

    @GetMapping("/me/runs/{id}/pdf")
    public ResponseEntity<?> pdf(@PathVariable Long id, HttpServletRequest request) {
        try {
            byte[] bytes = runnerAccountService.pdf(tokenFrom(request), id);
            return ResponseEntity.ok()
                    .contentType(MediaType.APPLICATION_PDF)
                    .cacheControl(CacheControl.noStore())
                    .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"corner-run-club-" + id + ".pdf\"")
                    .body(bytes);
        } catch (CornerPubException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }

    @GetMapping("/me/runs/{id}/qr.png")
    public ResponseEntity<?> qr(@PathVariable Long id, HttpServletRequest request) {
        try {
            byte[] bytes = runnerAccountService.qrPng(tokenFrom(request), id);
            return ResponseEntity.ok()
                    .contentType(MediaType.IMAGE_PNG)
                    .cacheControl(CacheControl.noStore())
                    .body(bytes);
        } catch (CornerPubException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }

    private String tokenFrom(HttpServletRequest request) {
        String header = request.getHeader("X-Runner-Token");
        if (header != null && !header.isBlank()) {
            return header.trim();
        }
        Cookie[] cookies = request.getCookies();
        if (cookies == null) {
            return null;
        }
        for (Cookie cookie : cookies) {
            if (COOKIE.equals(cookie.getName())) {
                return cookie.getValue();
            }
        }
        return null;
    }

    private void writeCookie(HttpServletRequest request, HttpServletResponse response, String token) {
        Cookie cookie = new Cookie(COOKIE, token);
        cookie.setHttpOnly(true);
        cookie.setPath("/");
        cookie.setMaxAge(60 * 60 * 24 * 60);
        cookie.setSecure(isHttps(request));
        response.addCookie(cookie);
    }

    private void clearCookie(HttpServletRequest request, HttpServletResponse response) {
        Cookie cookie = new Cookie(COOKIE, "");
        cookie.setHttpOnly(true);
        cookie.setPath("/");
        cookie.setMaxAge(0);
        cookie.setSecure(isHttps(request));
        response.addCookie(cookie);
    }

    private boolean isHttps(HttpServletRequest request) {
        if (request.isSecure()) {
            return true;
        }
        String proto = request.getHeader("X-Forwarded-Proto");
        return proto != null && proto.equalsIgnoreCase("https");
    }
}
