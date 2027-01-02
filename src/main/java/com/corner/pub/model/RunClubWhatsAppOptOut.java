package com.corner.pub.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.LocalDateTime;

/** Runner che ha chiesto di non ricevere messaggi WhatsApp. Vale per tutte le uscite. */
@Entity
@Table(name = "run_club_whatsapp_opt_out")
public class RunClubWhatsAppOptOut {

    @Id
    @Column(name = "user_id")
    private Long userId;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    protected RunClubWhatsAppOptOut() {
    }

    public RunClubWhatsAppOptOut(Long userId, LocalDateTime createdAt) {
        this.userId = userId;
        this.createdAt = createdAt;
    }

    public Long getUserId() { return userId; }
}
