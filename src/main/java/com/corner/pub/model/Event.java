package com.corner.pub.model;

import jakarta.persistence.*;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "event")
public class Event {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String titolo;
    private String descrizione;

    @Column(name = "data", nullable = false)
    private LocalDateTime data;

    @Column(name = "posti_totali")
    private Integer postiTotali;

    @Column(name = "poster_url", length = 512)
    private String posterUrl;

    @Column(name = "poster_public_id", length = 255)
    private String posterPublicId;

    /** Formula / locandina speciale (es. All You Can Eat). */
    @Column(name = "speciale", nullable = false, columnDefinition = "boolean default false")
    private boolean speciale = false;

    /** Collegamento alla tabella speciale (annuncio di periodo). */
    @Column(name = "speciale_id")
    private Long specialeId;

    /** Evento normale subordinato a uno speciale. */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "parent_event_id")
    private Event parentEvent;

    @OneToMany(mappedBy = "parentEvent", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<Event> childEvents = new ArrayList<>();

    /** Se true, si ripete ogni settimana nel giorno indicato. */
    @Column(name = "ricorrente", nullable = false)
    private boolean ricorrente = false;

    /** ISO-8601: 1=Lunedì … 7=Domenica (singolo giorno, usato anche dal Run Club). */
    @Column(name = "giorno_settimana")
    private Integer giornoSettimana;

    /**
     * Giorni della settimana CSV (1–7), modello storico degli speciali/ricorrenze
     * virtuali (es. "5" = ogni venerdì). Non eliminare: dati produzione.
     */
    @Column(name = "giorni_settimana", length = 32)
    private String giorniSettimana;

    /** Fine ricorrenza; null = per sempre. */
    @Column(name = "data_fine")
    private LocalDate dataFine;

    /** Uscita del Corner Run Club, separata dagli eventi del pub. */
    @Column(name = "run_club", nullable = false, columnDefinition = "boolean default false")
    private boolean runClub = false;

    @Column(length = 180)
    private String luogo;

    @Column(length = 40)
    private String distanza;

    @Column(length = 40)
    private String ritmo;

    /** Chiusa al pubblico (meteo, organizzazione) ma ancora visibile allo staff. */
    @Column(name = "annullata", nullable = false, columnDefinition = "boolean default false")
    private boolean annullata = false;

    /** Quota in euro da pagare al ritrovo. 0 = gratis. */
    @Column(name = "quota_euro")
    private Integer quotaEuro;

    /** Posti extra Run Club a quota ridotta, senza maglietta. Si sommano a postiTotali. Null o 0 = nessuno. */
    @Column(name = "posti_senza_maglietta")
    private Integer postiSenzaMaglietta;

    /** Quota in euro dei posti senza maglietta. */
    @Column(name = "quota_senza_maglietta_euro")
    private Integer quotaSenzaMagliettaEuro;

    @Column(name = "created_at")
    private LocalDateTime createdAt = LocalDateTime.now();

    @OneToMany(mappedBy = "event", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<EventRegistration> registrations;

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public String getTitolo() {
        return titolo;
    }

    public void setTitolo(String titolo) {
        this.titolo = titolo;
    }

    public String getDescrizione() {
        return descrizione;
    }

    public void setDescrizione(String descrizione) {
        this.descrizione = descrizione;
    }

    public LocalDateTime getData() {
        return data;
    }

    public void setData(LocalDateTime data) {
        this.data = data;
    }

    public Integer getPostiTotali() {
        return postiTotali;
    }

    public void setPostiTotali(Integer postiTotali) {
        this.postiTotali = postiTotali;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(LocalDateTime createdAt) {
        this.createdAt = createdAt;
    }

    public List<EventRegistration> getRegistrations() {
        return registrations;
    }

    public void setRegistrations(List<EventRegistration> registrations) {
        this.registrations = registrations;
    }

    public String getPosterUrl() {
        return posterUrl;
    }

    public void setPosterUrl(String posterUrl) {
        this.posterUrl = posterUrl;
    }

    public String getPosterPublicId() {
        return posterPublicId;
    }

    public void setPosterPublicId(String posterPublicId) {
        this.posterPublicId = posterPublicId;
    }

    public boolean isSpeciale() {
        return speciale;
    }

    public void setSpeciale(boolean speciale) {
        this.speciale = speciale;
    }

    public Long getSpecialeId() {
        return specialeId;
    }

    public void setSpecialeId(Long specialeId) {
        this.specialeId = specialeId;
    }

    public Event getParentEvent() {
        return parentEvent;
    }

    public void setParentEvent(Event parentEvent) {
        this.parentEvent = parentEvent;
    }

    public List<Event> getChildEvents() {
        return childEvents;
    }

    public void setChildEvents(List<Event> childEvents) {
        this.childEvents = childEvents;
    }

    public boolean isRicorrente() {
        return ricorrente;
    }

    public void setRicorrente(boolean ricorrente) {
        this.ricorrente = ricorrente;
    }

    public Integer getGiornoSettimana() {
        return giornoSettimana;
    }

    public void setGiornoSettimana(Integer giornoSettimana) {
        this.giornoSettimana = giornoSettimana;
    }

    public String getGiorniSettimana() {
        return giorniSettimana;
    }

    public void setGiorniSettimana(String giorniSettimana) {
        this.giorniSettimana = giorniSettimana;
    }

    /** Giorni effettivi per la ricorrenza virtuale (CSV o singolo giorno). */
    public String effectiveGiorniSettimana() {
        if (giorniSettimana != null && !giorniSettimana.isBlank()) {
            return giorniSettimana;
        }
        return giornoSettimana != null ? String.valueOf(giornoSettimana) : null;
    }

    public LocalDate getDataFine() {
        return dataFine;
    }

    public void setDataFine(LocalDate dataFine) {
        this.dataFine = dataFine;
    }

    public boolean isRunClub() {
        return runClub;
    }

    public void setRunClub(boolean runClub) {
        this.runClub = runClub;
    }

    public String getLuogo() {
        return luogo;
    }

    public void setLuogo(String luogo) {
        this.luogo = luogo;
    }

    public String getDistanza() {
        return distanza;
    }

    public void setDistanza(String distanza) {
        this.distanza = distanza;
    }

    public String getRitmo() {
        return ritmo;
    }

    public void setRitmo(String ritmo) {
        this.ritmo = ritmo;
    }

    public boolean isAnnullata() {
        return annullata;
    }

    public void setAnnullata(boolean annullata) {
        this.annullata = annullata;
    }

    public Integer getQuotaEuro() {
        return quotaEuro;
    }

    public void setQuotaEuro(Integer quotaEuro) {
        this.quotaEuro = quotaEuro;
    }

    public Integer getPostiSenzaMaglietta() {
        return postiSenzaMaglietta;
    }

    public void setPostiSenzaMaglietta(Integer postiSenzaMaglietta) {
        this.postiSenzaMaglietta = postiSenzaMaglietta;
    }

    public Integer getQuotaSenzaMagliettaEuro() {
        return quotaSenzaMagliettaEuro;
    }

    public void setQuotaSenzaMagliettaEuro(Integer quotaSenzaMagliettaEuro) {
        this.quotaSenzaMagliettaEuro = quotaSenzaMagliettaEuro;
    }

    public boolean hasPostiSenzaMaglietta() {
        return postiSenzaMaglietta != null && postiSenzaMaglietta > 0;
    }
}
