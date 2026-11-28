package com.corner.pub.controller;

import com.corner.pub.dto.response.AdventDayResponse;
import com.corner.pub.service.AdventService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/advent")
public class AdventController {

    private final AdventService adventService;

    public AdventController(AdventService adventService) {
        this.adventService = adventService;
    }

    @GetMapping("/oggi")
    public ResponseEntity<AdventDayResponse> getOggi() {
        return adventService.getTodayPromo()
                .map(ResponseEntity::ok)
                .orElseGet(() -> ResponseEntity.noContent().build());
    }
}
