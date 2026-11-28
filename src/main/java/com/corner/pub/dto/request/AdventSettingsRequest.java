package com.corner.pub.dto.request;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;

public class AdventSettingsRequest {

    private Boolean abilitato;

    /** 1–23 per forzare un giorno in anteprima; null/0 per disattivare. */
    @Min(0)
    @Max(23)
    private Integer forzaGiorno;

    /** Test indipendente dal giorno di calendario. */
    private Boolean testAttivo;

    @Size(max = 120)
    private String testTitolo;

    @Size(max = 180)
    private String testPremio;

    @Size(max = 1000)
    private String testDescrizione;

    public Boolean getAbilitato() {
        return abilitato;
    }

    public void setAbilitato(Boolean abilitato) {
        this.abilitato = abilitato;
    }

    public Integer getForzaGiorno() {
        return forzaGiorno;
    }

    public void setForzaGiorno(Integer forzaGiorno) {
        this.forzaGiorno = forzaGiorno;
    }

    public Boolean getTestAttivo() {
        return testAttivo;
    }

    public void setTestAttivo(Boolean testAttivo) {
        this.testAttivo = testAttivo;
    }

    public String getTestTitolo() {
        return testTitolo;
    }

    public void setTestTitolo(String testTitolo) {
        this.testTitolo = testTitolo;
    }

    public String getTestPremio() {
        return testPremio;
    }

    public void setTestPremio(String testPremio) {
        this.testPremio = testPremio;
    }

    public String getTestDescrizione() {
        return testDescrizione;
    }

    public void setTestDescrizione(String testDescrizione) {
        this.testDescrizione = testDescrizione;
    }
}
