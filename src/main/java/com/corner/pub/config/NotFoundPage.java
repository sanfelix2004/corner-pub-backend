package com.corner.pub.config;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.nio.charset.StandardCharsets;

/** Pagina 404 del sito, con lo stato HTTP corretto. */
@Component
public class NotFoundPage {

    private final byte[] html;

    public NotFoundPage() throws IOException {
        this.html = new ClassPathResource("static/404.html").getContentAsByteArray();
    }

    /** Solo chi naviga riceve la pagina: file mancanti e chiamate API hanno una risposta vuota. */
    public void write(HttpServletRequest request, HttpServletResponse response) throws IOException {
        response.setStatus(HttpServletResponse.SC_NOT_FOUND);
        String accept = request.getHeader("Accept");
        if (accept == null || !accept.contains("text/html")) {
            return;
        }
        response.setContentType("text/html");
        response.setCharacterEncoding(StandardCharsets.UTF_8.name());
        response.setHeader("Cache-Control", "no-cache");
        response.setContentLength(html.length);
        if (!"HEAD".equals(request.getMethod())) {
            response.getOutputStream().write(html);
        }
    }
}
