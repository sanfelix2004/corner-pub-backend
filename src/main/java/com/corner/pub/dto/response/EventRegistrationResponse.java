package com.corner.pub.dto.response;

import com.corner.pub.model.EventRegistration;

import java.time.LocalDateTime;

public class EventRegistrationResponse {

    private String name;
    private String surname;
    private Long id;
    private LocalDateTime createdAt;
    private EventResponse event;
    private UserResponse user;
    private int partecipanti;
    private String phone;
    private String note;
    private String tableNumber; // 🔹 nuovo campo
    private String allergensNote; // 🔹 nuovo campo
    private String privacyPolicyVersion; // 🔹 nuovo campo
    private Boolean attending;
    private java.time.LocalDateTime attendanceRespondedAt;
    private String ticketCode;
    private java.time.LocalDateTime checkedInAt;
    private Boolean rulesAccepted;
    private String rulesVersion;
    private Boolean fitnessDeclared;
    private Boolean photoConsent;
    private String email;
    private String paceCategory;
    private String paymentStatus;
    private boolean senzaMaglietta;
    private int quotaDovuta;
    private java.time.LocalDateTime paidAt;
    private java.time.LocalDate occurrenceDate;
    private java.time.LocalTime occurrenceTime;

    public EventRegistrationResponse() {
    }

    public EventRegistrationResponse(EventRegistration reg) {
        this.id = reg.getId();
        this.createdAt = reg.getCreatedAt();

        if (reg.getUser() != null) {
            this.user = new UserResponse(reg.getUser());
            this.name = reg.getUser().getName();
            this.surname = reg.getUser().getSurname();
            this.phone = reg.getUser().getPhone();
            this.partecipanti = reg.getPartecipanti();
        }

        if (reg.getEvent() != null) {
            long totaleIscritti = reg.getEvent().getRegistrations() != null
                    ? reg.getEvent().getRegistrations().stream()
                            .mapToLong(EventRegistration::getPartecipanti)
                            .sum()
                    : reg.getPartecipanti();

            this.event = new EventResponse(reg.getEvent(), totaleIscritti);
        }

        this.note = reg.getNote();
        this.tableNumber = reg.getTableNumber(); // 🔹 assegno il tavolo
        this.allergensNote = reg.getAllergensNote();
        this.privacyPolicyVersion = reg.getPrivacyPolicyVersion();
        this.attending = reg.getAttending();
        this.attendanceRespondedAt = reg.getAttendanceRespondedAt();
        this.ticketCode = reg.getTicketCode();
        this.checkedInAt = reg.getCheckedInAt();
        this.rulesAccepted = reg.getRulesAccepted();
        this.rulesVersion = reg.getRulesVersion();
        this.fitnessDeclared = reg.getFitnessDeclared();
        this.photoConsent = reg.getPhotoConsent();
        this.email = reg.getEmail();
        this.paceCategory = reg.getPaceCategory();
        this.paymentStatus = reg.getPaymentStatus();
        this.senzaMaglietta = reg.isSenzaMaglietta();
        this.quotaDovuta = reg.getEvent() == null ? 0 : reg.quotaDovuta();
        this.paidAt = reg.getPaidAt();
        this.occurrenceDate = reg.getOccurrenceDate();
        this.occurrenceTime = reg.getOccurrenceTime();
    }

    public EventRegistrationResponse(Long id, LocalDateTime createdAt, EventResponse eventResponse,
            UserResponse userResponse, int partecipanti) {
        this.id = id;
        this.createdAt = createdAt;
        this.event = eventResponse;
        this.user = userResponse;
        this.partecipanti = partecipanti;
    }

    // Getter & Setter
    public String getNote() {
        return note;
    }

    public void setNote(String note) {
        this.note = note;
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(LocalDateTime createdAt) {
        this.createdAt = createdAt;
    }

    public EventResponse getEvent() {
        return event;
    }

    public void setEvent(EventResponse event) {
        this.event = event;
    }

    public UserResponse getUser() {
        return user;
    }

    public void setUser(UserResponse user) {
        this.user = user;
    }

    public int getPartecipanti() {
        return partecipanti;
    }

    public void setPartecipanti(int partecipanti) {
        this.partecipanti = partecipanti;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public String getSurname() {
        return surname;
    }

    public void setSurname(String surname) {
        this.surname = surname;
    }

    public String getPhone() {
        return phone;
    }

    public void setPhone(String phone) {
        this.phone = phone;
    }

    public String getTableNumber() {
        return tableNumber;
    }

    public void setTableNumber(String tableNumber) {
        this.tableNumber = tableNumber;
    }

    public String getAllergensNote() {
        return allergensNote;
    }

    public void setAllergensNote(String allergensNote) {
        this.allergensNote = allergensNote;
    }

    public String getPrivacyPolicyVersion() {
        return privacyPolicyVersion;
    }

    public void setPrivacyPolicyVersion(String privacyPolicyVersion) {
        this.privacyPolicyVersion = privacyPolicyVersion;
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

    public String getTicketCode() { return ticketCode; }
    public void setTicketCode(String ticketCode) { this.ticketCode = ticketCode; }
    public LocalDateTime getCheckedInAt() { return checkedInAt; }
    public void setCheckedInAt(LocalDateTime checkedInAt) { this.checkedInAt = checkedInAt; }
    public Boolean getRulesAccepted() { return rulesAccepted; }
    public void setRulesAccepted(Boolean rulesAccepted) { this.rulesAccepted = rulesAccepted; }
    public String getRulesVersion() { return rulesVersion; }
    public void setRulesVersion(String rulesVersion) { this.rulesVersion = rulesVersion; }
    public Boolean getFitnessDeclared() { return fitnessDeclared; }
    public void setFitnessDeclared(Boolean fitnessDeclared) { this.fitnessDeclared = fitnessDeclared; }
    public Boolean getPhotoConsent() { return photoConsent; }
    public void setPhotoConsent(Boolean photoConsent) { this.photoConsent = photoConsent; }
    public String getEmail() { return email; }
    public void setEmail(String email) { this.email = email; }
    public String getPaceCategory() { return paceCategory; }
    public void setPaceCategory(String paceCategory) { this.paceCategory = paceCategory; }
    public String getPaymentStatus() { return paymentStatus; }
    public void setPaymentStatus(String paymentStatus) { this.paymentStatus = paymentStatus; }
    public boolean isSenzaMaglietta() { return senzaMaglietta; }
    public void setSenzaMaglietta(boolean senzaMaglietta) { this.senzaMaglietta = senzaMaglietta; }
    public int getQuotaDovuta() { return quotaDovuta; }
    public void setQuotaDovuta(int quotaDovuta) { this.quotaDovuta = quotaDovuta; }
    public LocalDateTime getPaidAt() { return paidAt; }
    public void setPaidAt(LocalDateTime paidAt) { this.paidAt = paidAt; }
    public java.time.LocalDate getOccurrenceDate() { return occurrenceDate; }
    public void setOccurrenceDate(java.time.LocalDate occurrenceDate) { this.occurrenceDate = occurrenceDate; }
    public java.time.LocalTime getOccurrenceTime() { return occurrenceTime; }
    public void setOccurrenceTime(java.time.LocalTime occurrenceTime) { this.occurrenceTime = occurrenceTime; }
}
