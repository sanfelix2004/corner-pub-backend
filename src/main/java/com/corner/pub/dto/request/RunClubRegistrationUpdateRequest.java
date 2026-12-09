package com.corner.pub.dto.request;

public class RunClubRegistrationUpdateRequest {

    private String name;
    private String surname;
    private String phone;
    private String email;
    private String paceCategory;
    private String note;
    private String paymentStatus;
    private Boolean photoConsent;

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

    public String getEmail() {
        return email;
    }

    public void setEmail(String email) {
        this.email = email;
    }

    public String getPaceCategory() {
        return paceCategory;
    }

    public void setPaceCategory(String paceCategory) {
        this.paceCategory = paceCategory;
    }

    public String getNote() {
        return note;
    }

    public void setNote(String note) {
        this.note = note;
    }

    public String getPaymentStatus() {
        return paymentStatus;
    }

    public void setPaymentStatus(String paymentStatus) {
        this.paymentStatus = paymentStatus;
    }

    public Boolean getPhotoConsent() {
        return photoConsent;
    }

    public void setPhotoConsent(Boolean photoConsent) {
        this.photoConsent = photoConsent;
    }
}
