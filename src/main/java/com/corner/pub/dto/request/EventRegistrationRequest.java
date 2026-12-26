package com.corner.pub.dto.request;

import org.springframework.web.multipart.MultipartFile;

public class EventRegistrationRequest {
    @jakarta.validation.constraints.NotBlank(message = "Il nome è obbligatorio")
    private String name;

    @jakarta.validation.constraints.NotBlank(message = "Il cognome è obbligatorio")
    private String surname;

    @jakarta.validation.constraints.Pattern(regexp = "^\\d+$", message = "Il telefono deve contenere solo numeri")
    private String phone;
    private String note; // <-- aggiunto
    private Boolean privacyAccepted; // Aggiunto per GDPR
    private Boolean rulesAccepted;
    private Boolean fitnessDeclared;
    private Boolean photoConsent;
    /** Run Club: true se il runner sceglie (e accetta) il posto a quota ridotta senza maglietta. */
    private Boolean senzaMaglietta;
    private String email;
    private String paceCategory;
    /** Se valorizzata in iscrizione Run Club, crea anche l'area personale. */
    private String password;

    // Allergeni
    private String allergensNote;
    private Boolean allergensConsent;

    private int partecipanti = 1; // default 1
    private MultipartFile poster;

    private java.time.LocalDate occurrenceDate;
    private java.time.LocalTime occurrenceTime;

    // GETTER & SETTER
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

    public MultipartFile getPoster() {
        return poster;
    }

    public void setPoster(MultipartFile poster) {
        this.poster = poster;
    }

    public Boolean getPrivacyAccepted() {
        return privacyAccepted;
    }

    public void setPrivacyAccepted(Boolean privacyAccepted) {
        this.privacyAccepted = privacyAccepted;
    }

    public Boolean getRulesAccepted() {
        return rulesAccepted;
    }

    public void setRulesAccepted(Boolean rulesAccepted) {
        this.rulesAccepted = rulesAccepted;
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

    public Boolean getSenzaMaglietta() { return senzaMaglietta; }
    public void setSenzaMaglietta(Boolean senzaMaglietta) { this.senzaMaglietta = senzaMaglietta; }
    public String getEmail() { return email; }
    public void setEmail(String email) { this.email = email; }
    public String getPaceCategory() { return paceCategory; }
    public void setPaceCategory(String paceCategory) { this.paceCategory = paceCategory; }
    public String getPassword() { return password; }
    public void setPassword(String password) { this.password = password; }

    public java.time.LocalDate getOccurrenceDate() { return occurrenceDate; }
    public void setOccurrenceDate(java.time.LocalDate occurrenceDate) { this.occurrenceDate = occurrenceDate; }
    public java.time.LocalTime getOccurrenceTime() { return occurrenceTime; }
    public void setOccurrenceTime(java.time.LocalTime occurrenceTime) { this.occurrenceTime = occurrenceTime; }
}
