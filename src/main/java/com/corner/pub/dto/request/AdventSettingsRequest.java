package com.corner.pub.dto.request;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;

public class AdventSettingsRequest {

    private Boolean abilitato;

    /** 1–23 per forzare un giorno in anteprima; null/0 per disattivare. */
    @Min(0)
    @Max(23)
    private Integer forzaGiorno;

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
}
