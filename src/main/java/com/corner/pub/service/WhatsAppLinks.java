package com.corner.pub.service;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;

/** Link wa.me con il messaggio già scritto. */
final class WhatsAppLinks {

    private WhatsAppLinks() {
    }

    /**
     * Numero in formato internazionale, o stringa vuota se manca.
     * Un cellulare come 392 1234567 inizia per 39 ma il prefisso gli manca: decide la lunghezza.
     */
    static String number(String phone) {
        String digits = phone == null ? "" : phone.replaceAll("[^0-9]", "").replaceFirst("^00", "");
        if (digits.isEmpty()) {
            return "";
        }
        return digits.length() <= 10 ? "39" + digits : digits;
    }

    /** "#" se il numero manca. Gli spazi sono %20: il "+" non viene decodificato da tutte le app. */
    static String link(String phone, String text) {
        String number = number(phone);
        if (number.isEmpty()) {
            return "#";
        }
        return "https://wa.me/" + number + "?text="
                + URLEncoder.encode(text, StandardCharsets.UTF_8).replace("+", "%20");
    }
}
