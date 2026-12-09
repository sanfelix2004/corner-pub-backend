package com.corner.pub.dto.response;

import com.corner.pub.model.RunnerAccount;

public class RunnerAccountResponse {

    private Long id;
    private String email;
    private String name;
    private String surname;
    private String phone;
    private boolean hasPassword;
    private boolean googleLinked;

    public RunnerAccountResponse() {
    }

    public RunnerAccountResponse(RunnerAccount account) {
        this.id = account.getId();
        this.email = account.getEmail();
        this.name = account.getName();
        this.surname = account.getSurname();
        this.phone = account.getPhone();
        this.hasPassword = account.getPasswordHash() != null && !account.getPasswordHash().isBlank();
        this.googleLinked = account.getGoogleSub() != null && !account.getGoogleSub().isBlank();
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public String getEmail() {
        return email;
    }

    public void setEmail(String email) {
        this.email = email;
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

    public boolean isHasPassword() {
        return hasPassword;
    }

    public void setHasPassword(boolean hasPassword) {
        this.hasPassword = hasPassword;
    }

    public boolean isGoogleLinked() {
        return googleLinked;
    }

    public void setGoogleLinked(boolean googleLinked) {
        this.googleLinked = googleLinked;
    }
}
