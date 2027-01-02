package com.corner.pub.dto.request;

/** Messaggio già personalizzato per un iscritto. Con prova=true arriva allo staff e non all'iscritto. */
public record RunClubEmailRequest(String oggetto, String testo, boolean prova) {
}
