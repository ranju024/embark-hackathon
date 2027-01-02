from django.conf import settings
from django.db import models
from households.models import Household


class ComplianceCheck(models.Model):
    STATUS_CHOICES = [
        ("pending_review", "Pending Review"),
        ("compliant", "Compliant"),
        ("non_compliant", "Non-Compliant"),
    ]

    WASTE_TYPE_CHOICES = [
        ("organic", "Organic Only"),
        ("dry", "Dry Only"),
        ("both", "Both Types"),
    ]

    household = models.ForeignKey(
        Household,
        on_delete=models.PROTECT,
        related_name="compliance_checks",
    )

    # The collector who submitted this record.
    # Nullable to preserve records created before this field existed.
    collector = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="submitted_compliance_checks",
    )

    photo = models.ImageField(upload_to="compliance_photos/%Y/%m/")
    status = models.CharField(
        max_length=20,
        choices=STATUS_CHOICES,
        default="pending_review",
    )
    notes = models.CharField(max_length=300, blank=True)

    checked_at = models.DateTimeField(auto_now_add=True)
    waste_type = models.CharField(max_length=10, choices=WASTE_TYPE_CHOICES)
    weight_kg = models.DecimalField(max_digits=6, decimal_places=2)

    def __str__(self):
        return (
            f"{self.household} - {self.status} "
            f"on {self.checked_at.date()}"
        )


class ComplianceCheckPhoto(models.Model):
    compliance_check = models.ForeignKey(
        ComplianceCheck,
        on_delete=models.CASCADE,
        related_name="photos",
    )
    image = models.ImageField(upload_to="compliance_photos/%Y/%m/")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["id"]

    def __str__(self):
        return f"Photo for check {self.compliance_check_id}"