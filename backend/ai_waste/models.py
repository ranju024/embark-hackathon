from django.conf import settings
from django.db import models
from core.waste_categories import WASTE_CATEGORY_CHOICES


class WasteFeedback(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    original_label = models.CharField(max_length=50)
    corrected_label = models.CharField(max_length=50, choices=WASTE_CATEGORY_CHOICES)
    confidence = models.FloatField()
    image = models.ImageField(upload_to="ai_waste/feedback/%Y/%m/", null=True, blank=True)
    include_in_training = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.original_label} → {self.corrected_label}"
