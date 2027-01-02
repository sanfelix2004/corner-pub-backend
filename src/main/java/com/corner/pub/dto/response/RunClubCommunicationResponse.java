package com.corner.pub.dto.response;

import com.corner.pub.model.RunClubCommunication;
import com.corner.pub.model.RunClubCommunicationRecipient;
import com.corner.pub.model.RunClubCommunicationRecipient.Status;

import java.time.LocalDateTime;
import java.util.List;

/** Una comunicazione dello storico. recipients è null nell'elenco e presente nel dettaglio. */
public record RunClubCommunicationResponse(Long id, Long eventId, String eventTitle, LocalDateTime eventDate,
                                           String message, String posterUrl, LocalDateTime createdAt, String stato,
                                           int destinatari, long inviati, long nonInviati,
                                           List<Recipient> recipients) {

    public record Recipient(Long registrationId, Status status, LocalDateTime updatedAt) {
    }

    public static RunClubCommunicationResponse of(RunClubCommunication source, boolean withRecipients) {
        List<RunClubCommunicationRecipient> rows = source.getRecipients();
        boolean pending = rows.stream().anyMatch(RunClubCommunicationRecipient::isPending);
        String stato = !pending ? "COMPLETATA" : source.getClosedAt() != null ? "INTERROTTA" : "IN_CORSO";
        return new RunClubCommunicationResponse(source.getId(), source.getEventId(), source.getEventTitle(),
                source.getEventDate(), source.getMessage(), source.getPosterUrl(), source.getCreatedAt(), stato,
                rows.size(), count(rows, Status.INVIATO), count(rows, Status.NON_INVIATO),
                withRecipients ? rows.stream()
                        .map(row -> new Recipient(row.getRegistrationId(), row.getStatus(), row.getUpdatedAt()))
                        .toList() : null);
    }

    private static long count(List<RunClubCommunicationRecipient> rows, Status status) {
        return rows.stream().filter(row -> row.getStatus() == status).count();
    }
}
