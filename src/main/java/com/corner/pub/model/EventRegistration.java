package com.corner.pub.model;

import jakarta.persistence.*;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;

@Entity
@Table(name = "event_registration", uniqueConstraints = @UniqueConstraint(
        name = "uk_event_reg_user_event_occ",
        columnNames = { "user_id", "event_id", "occurrence_date" }))
public class EventRegistration {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(optional = false)
    @JoinColumn(name = "user_id")
    private User user;

    @ManyToOne(optional = false)
    @JoinColumn(name = "event_id")
    private Event event;

    @Column(name = "created_at")
    private LocalDateTime createdAt = LocalDateTime.now();

    @Column(name = "occurrence_date")
    private LocalDate occurrenceDate;

    @Column(name = "occurrence_time")
    private LocalTime occurrenceTime;

    @Column(nullable = false)
    private int partecipanti;

    @Column
    private String note;

    @Column(name = "allergens_note")
    private String allergensNote;

    @Column(name = "allergens_consent")
    private Boolean allergensConsent;

    @Column
    private String tableNumber;

    @Column(name = "confirmation_token", unique = true, length = 64)
    private String confirmationToken;

    @Column(name = "attending")
    private Boolean attending;

    @Column(name = "attendance_responded_at")
    private LocalDateTime attendanceRespondedAt;

    @Column(name = "privacy_policy_version")
    private String privacyPolicyVersion;

    /** Codice del pass Run Club, stampato nel QR. */
    @Column(name = "ticket_code", unique = true, length = 16)
    private String ticketCode;

    @Column(name = "checked_in_at")
    private LocalDateTime checkedInAt;

    @Column(name = "rules_accepted")
    private Boolean rulesAccepted;

    @Column(name = "rules_version", length = 32)
    private String rulesVersion;

    @Column(name = "fitness_declared")
    private Boolean fitnessDeclared;

    @Column(name = "photo_consent")
    private Boolean photoConsent;

    @Column(length = 120)
    private String email;

    @Column(name = "pace_category", length = 40)
    private String paceCategory;

    /** PENDING_PAYMENT, PAID oppure FREE. */
    @Column(name = "payment_status", length = 32)
    private String paymentStatus;

    @Column(name = "paid_at")
    private LocalDateTime paidAt;

    /** True per chi ha preso un posto Run Club a quota ridotta, senza maglietta. */
    @Column(name = "senza_maglietta")
    private Boolean senzaMaglietta;

    public boolean isSenzaMaglietta() {
        return Boolean.TRUE.equals(senzaMaglietta);
    }

    public void setSenzaMaglietta(Boolean senzaMaglietta) {
        this.senzaMaglietta = senzaMaglietta;
    }

    /** Quota dovuta da questo iscritto: dipende dal tipo di posto scelto. */
    public int quotaDovuta() {
        Integer quota = isSenzaMaglietta() ? event.getQuotaSenzaMagliettaEuro() : event.getQuotaEuro();
        return quota == null ? 0 : quota;
    }

    public String getNote() {
        return note;
    }

    public void setNote(String note) {
        this.note = note;
    }

    public String getAllergensNote() {
        return allergensNote;
    }

    public void setAllergensNote(String allergensNote) {
        this.allergensNote = allergensNote;
    }

    public Boolean getAllergensConsent() {
        return allergensConsent;
    }

    public void setAllergensConsent(Boolean allergensConsent) {
        this.allergensConsent = allergensConsent;
    }

    public int getPartecipanti() {
        return partecipanti;
    }

    public void setPartecipanti(int partecipanti) {
        this.partecipanti = partecipanti;
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public User getUser() {
        return user;
    }

    public void setUser(User user) {
        this.user = user;
    }

    public Event getEvent() {
        return event;
    }

    public void setEvent(Event event) {
        this.event = event;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(LocalDateTime createdAt) {
        this.createdAt = createdAt;
    }

    public LocalDate getOccurrenceDate() {
        return occurrenceDate;
    }

    public void setOccurrenceDate(LocalDate occurrenceDate) {
        this.occurrenceDate = occurrenceDate;
    }

    public LocalTime getOccurrenceTime() {
        return occurrenceTime;
    }

    public void setOccurrenceTime(LocalTime occurrenceTime) {
        this.occurrenceTime = occurrenceTime;
    }

    public String getTableNumber() {
        return tableNumber;
    }

    public void setTableNumber(String tableNumber) {
        this.tableNumber = tableNumber;
    }

    public String getConfirmationToken() {
        return confirmationToken;
    }

    public void setConfirmationToken(String confirmationToken) {
        this.confirmationToken = confirmationToken;
    }

    public Boolean getAttending() {
        return attending;
    }

    public void setAttending(Boolean attending) {
        this.attending = attending;
    }

    public LocalDateTime getAttendanceRespondedAt() {
        return attendanceRespondedAt;
    }

    public void setAttendanceRespondedAt(LocalDateTime attendanceRespondedAt) {
        this.attendanceRespondedAt = attendanceRespondedAt;
    }

    public String getPrivacyPolicyVersion() {
        return privacyPolicyVersion;
    }

    public void setPrivacyPolicyVersion(String privacyPolicyVersion) {
        this.privacyPolicyVersion = privacyPolicyVersion;
    }

    public String getTicketCode() {
        return ticketCode;
    }

    public void setTicketCode(String ticketCode) {
        this.ticketCode = ticketCode;
    }

    public LocalDateTime getCheckedInAt() {
        return checkedInAt;
    }

    public void setCheckedInAt(LocalDateTime checkedInAt) {
        this.checkedInAt = checkedInAt;
    }

    public Boolean getRulesAccepted() {
        return rulesAccepted;
    }

    public void setRulesAccepted(Boolean rulesAccepted) {
        this.rulesAccepted = rulesAccepted;
    }

    public String getRulesVersion() {
        return rulesVersion;
    }

    public void setRulesVersion(String rulesVersion) {
        this.rulesVersion = rulesVersion;
    }

    public Boolean getFitnessDeclared() {
        return fitnessDeclared;
    }

    public void setFitnessDeclared(Boolean fitnessDeclared) {
        this.fitnessDeclared = fitnessDeclared;
    }

    public Boolean getPhotoConsent() {
        return photoConsent;
    }

    public void setPhotoConsent(Boolean photoConsent) {
        this.photoConsent = photoConsent;
    }

    public String getEmail() { return email; }
    public void setEmail(String email) { this.email = email; }
    public String getPaceCategory() { return paceCategory; }
    public void setPaceCategory(String paceCategory) { this.paceCategory = paceCategory; }
    public String getPaymentStatus() { return paymentStatus; }
    public void setPaymentStatus(String paymentStatus) { this.paymentStatus = paymentStatus; }
    public LocalDateTime getPaidAt() { return paidAt; }
    public void setPaidAt(LocalDateTime paidAt) { this.paidAt = paidAt; }
}
