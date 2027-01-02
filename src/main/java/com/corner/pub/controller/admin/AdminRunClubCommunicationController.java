package com.corner.pub.controller.admin;

import com.corner.pub.dto.response.RunClubCommunicationResponse;
import com.corner.pub.exception.CornerPubException;
import com.corner.pub.model.RunClubCommunicationRecipient.Status;
import com.corner.pub.service.RunClubCommunicationService;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.util.Map;
import java.util.Set;

/** Comunicazioni WhatsApp: protetto come il resto di /admin/run-club. */
@RestController
@RequestMapping("/admin/run-club/whatsapp")
public class AdminRunClubCommunicationController {

    private final RunClubCommunicationService service;

    public AdminRunClubCommunicationController(RunClubCommunicationService service) {
        this.service = service;
    }

    @GetMapping("/communications")
    public List<RunClubCommunicationResponse> list() {
        return service.list();
    }

    @PostMapping(value = "/communications", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public RunClubCommunicationResponse create(@RequestParam Long eventId, @RequestParam String message,
                                               @RequestParam Set<Long> registrationIds,
                                               @RequestParam(required = false) MultipartFile poster) {
        return service.create(eventId, message, registrationIds, poster);
    }

    @GetMapping("/communications/{id}")
    public RunClubCommunicationResponse detail(@PathVariable Long id) {
        return service.detail(id);
    }

    @PutMapping("/communications/{id}/recipients/{registrationId}")
    public RunClubCommunicationResponse mark(@PathVariable Long id, @PathVariable Long registrationId,
                                             @RequestParam Status status) {
        return service.mark(id, registrationId, status);
    }

    @PostMapping("/communications/{id}/close")
    public RunClubCommunicationResponse close(@PathVariable Long id) {
        return service.close(id);
    }

    @GetMapping("/opt-outs")
    public List<Long> optOuts() {
        return service.optOuts();
    }

    @PutMapping("/opt-outs/{userId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void optOut(@PathVariable Long userId) {
        service.setOptOut(userId, true);
    }

    @DeleteMapping("/opt-outs/{userId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void optIn(@PathVariable Long userId) {
        service.setOptOut(userId, false);
    }

    @ExceptionHandler(CornerPubException.class)
    public ResponseEntity<Map<String, String>> refused(CornerPubException e) {
        return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
    }
}
