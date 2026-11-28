package com.corner.pub.dto.response;

import com.corner.pub.model.AdventDay;

public class AdventDayResponse {

    private Long id;
    private int anno;
    private int giorno;
    private String titolo;
    private String descrizione;
    private String sconto;
    private boolean attivo;

    public AdventDayResponse() {
    }

    public AdventDayResponse(AdventDay day) {
        this.id = day.getId();
        this.anno = day.getAnno();
        this.giorno = day.getGiorno();
        this.titolo = day.getTitolo();
        this.descrizione = day.getDescrizione();
        this.sconto = day.getSconto();
        this.attivo = day.isAttivo();
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public int getAnno() {
        return anno;
    }

    public void setAnno(int anno) {
        this.anno = anno;
    }

    public int getGiorno() {
        return giorno;
    }

    public void setGiorno(int giorno) {
        this.giorno = giorno;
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

    public String getSconto() {
        return sconto;
    }

    public void setSconto(String sconto) {
        this.sconto = sconto;
    }

    public boolean isAttivo() {
        return attivo;
    }

    public void setAttivo(boolean attivo) {
        this.attivo = attivo;
    }
}
