package com.corner.pub.dto.request;

import jakarta.validation.constraints.Size;

public class AdventDayRequest {

    @Size(max = 120)
    private String titolo;

    @Size(max = 1000)
    private String descrizione;

    @Size(max = 180)
    private String sconto;

    private Boolean attivo;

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

    public Boolean getAttivo() {
        return attivo;
    }

    public void setAttivo(Boolean attivo) {
        this.attivo = attivo;
    }
}
