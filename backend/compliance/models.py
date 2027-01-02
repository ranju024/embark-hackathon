from django.conf import settings
from django.db import models
from households.models import Household
from core.waste_categories import WASTE_CATEGORY_CHOICES


class ComplianceCheck(models.Model):
    STATUS_CHOICES = [
        ("pending_review", "Pending Review"),
        ("compliant", "Compliant"),
        ("non_compliant", "Non-Compliant"),
    ]

    household = models.ForeignKey(Household, on_delete=models.PROTECT, related_name="compliance_checks")
    collector = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="submitted_compliance_checks")
    photo = models.ImageField(upload_to="compliance_photos/%Y/%m/")
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default="pending_review")
    notes = models.CharField(max_length=300, blank=True)
    checked_at = models.DateTimeField(auto_now_add=True)

    # Retained for historical records only.
    waste_type = models.CharField(max_length=10, null=True, blank=True)
    weight_kg = models.DecimalField(max_digits=6, decimal_places=2)

    def __str__(self):
        return f"{self.household} - {self.status} on {self.checked_at.date()}"


class CollectionWasteItem(models.Model):
    compliance_check = models.ForeignKey(ComplianceCheck, on_delete=models.CASCADE, related_name="waste_items")
    category = models.CharField(max_length=40, choices=WASTE_CATEGORY_CHOICES)
    weight_kg = models.DecimalField(max_digits=6, decimal_places=2)

    class Meta:
        ordering = ["id"]
        constraints = [
            models.UniqueConstraint(
                fields=["compliance_check", "category"],
                name="unique_category_per_collection",
            )
        ]

    def __str__(self):
        return f"{self.category} - Check {self.compliance_check_id}"


class ComplianceCheckPhoto(models.Model):
    compliance_check = models.ForeignKey(ComplianceCheck, on_delete=models.CASCADE, related_name="photos")
    image = models.ImageField(upload_to="compliance_photos/%Y/%m/")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["id"]

    def __str__(self):
        return f"Photo for check {self.compliance_check_id}"
