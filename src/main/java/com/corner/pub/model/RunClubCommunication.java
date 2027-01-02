package com.corner.pub.model;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.Table;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

/**
 * Comunicazione WhatsApp agli iscritti di un'uscita. Titolo e data restano leggibili nello storico
 * anche se l'uscita viene eliminata: per questo eventId non è un vincolo verso la tabella degli eventi.
 */
@Entity
@Table(name = "run_club_communication", indexes = @Index(name = "idx_rc_communication_event", columnList = "event_id"))
public class RunClubCommunication {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "event_id", nullable = false)
    private Long eventId;

    @Column(name = "event_title", nullable = false)
    private String eventTitle;

    @Column(name = "event_date")
    private LocalDateTime eventDate;

    @Column(nullable = false, length = 1500)
    private String message;

    @Column(name = "poster_url", length = 512)
    private String posterUrl;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    /** Valorizzata quando lo staff chiude l'invio prima di aver scritto a tutti. */
    @Column(name = "closed_at")
    private LocalDateTime closedAt;

    @OneToMany(mappedBy = "communication", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("id")
    private List<RunClubCommunicationRecipient> recipients = new ArrayList<>();

    public Long getId() { return id; }
    public Long getEventId() { return eventId; }
    public void setEventId(Long eventId) { this.eventId = eventId; }
    public String getEventTitle() { return eventTitle; }
    public void setEventTitle(String eventTitle) { this.eventTitle = eventTitle; }
    public LocalDateTime getEventDate() { return eventDate; }
    public void setEventDate(LocalDateTime eventDate) { this.eventDate = eventDate; }
    public String getMessage() { return message; }
    public void setMessage(String message) { this.message = message; }
    public String getPosterUrl() { return posterUrl; }
    public void setPosterUrl(String posterUrl) { this.posterUrl = posterUrl; }
    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }
    public LocalDateTime getClosedAt() { return closedAt; }
    public void setClosedAt(LocalDateTime closedAt) { this.closedAt = closedAt; }
    public List<RunClubCommunicationRecipient> getRecipients() { return recipients; }
}
