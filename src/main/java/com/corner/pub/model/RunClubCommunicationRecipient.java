package com.corner.pub.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

import java.time.LocalDateTime;

/**
 * Stato del messaggio per un iscritto. Nome e telefono non sono copiati: si leggono dall'iscrizione,
 * che può anche essere stata rimossa (registrationId non è un vincolo, per non bloccare le cancellazioni).
 */
@Entity
@Table(name = "run_club_communication_recipient",
        indexes = @Index(name = "idx_rc_recipient_communication", columnList = "communication_id"))
public class RunClubCommunicationRecipient {

    /** WhatsApp non comunica la consegna: INVIATO è la conferma data dallo staff. */
    public enum Status { DA_INVIARE, APERTO, INVIATO, NON_INVIATO }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(optional = false, fetch = FetchType.LAZY)
    @JoinColumn(name = "communication_id")
    private RunClubCommunication communication;

    @Column(name = "registration_id", nullable = false)
    private Long registrationId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private Status status = Status.DA_INVIARE;

    @Column(name = "updated_at")
    private LocalDateTime updatedAt;

    protected RunClubCommunicationRecipient() {
    }

    public RunClubCommunicationRecipient(RunClubCommunication communication, Long registrationId) {
        this.communication = communication;
        this.registrationId = registrationId;
    }

    public Long getRegistrationId() { return registrationId; }
    public Status getStatus() { return status; }
    public LocalDateTime getUpdatedAt() { return updatedAt; }

    public boolean isPending() {
        return status == Status.DA_INVIARE || status == Status.APERTO;
    }

    public void mark(Status status, LocalDateTime when) {
        this.status = status;
        this.updatedAt = when;
    }
}
