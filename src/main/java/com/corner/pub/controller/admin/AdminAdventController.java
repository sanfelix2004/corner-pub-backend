package com.corner.pub.controller.admin;

import com.corner.pub.dto.request.AdventDayRequest;
import com.corner.pub.dto.request.AdventSettingsRequest;
import com.corner.pub.dto.response.AdventAdminResponse;
import com.corner.pub.dto.response.AdventDayResponse;
import com.corner.pub.service.AdventService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/admin/advent")
public class AdminAdventController {

    private final AdventService adventService;

    public AdminAdventController(AdventService adventService) {
        this.adventService = adventService;
    }

    @GetMapping
    public ResponseEntity<AdventAdminResponse> getAll(
            @RequestParam(value = "anno", required = false) Integer anno
    ) {
        return ResponseEntity.ok(adventService.getAdmin(anno));
    }

    @PutMapping("/settings")
    public ResponseEntity<AdventAdminResponse> updateSettings(
            @Valid @RequestBody AdventSettingsRequest request
    ) {
        return ResponseEntity.ok(adventService.updateSettings(request));
    }

    @PutMapping("/{anno}/{giorno}")
    public ResponseEntity<AdventDayResponse> updateDay(
            @PathVariable int anno,
            @PathVariable int giorno,
            @Valid @RequestBody AdventDayRequest request
    ) {
        return ResponseEntity.ok(adventService.updateDay(anno, giorno, request));
    }
}
