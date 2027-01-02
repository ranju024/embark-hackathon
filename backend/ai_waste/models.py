from django.conf import settings
from django.db import models


class WasteFeedback(models.Model):
    CATEGORY_CHOICES = [
        ("Cardboard", "Cardboard"),
        ("Food Organics", "Food Organics"),
        ("Glass", "Glass"),
        ("Metal", "Metal"),
        ("Miscellaneous Trash", "Miscellaneous Trash"),
        ("Paper", "Paper"),
        ("Plastic", "Plastic"),
        ("Textile Trash", "Textile Trash"),
        ("Vegetation", "Vegetation"),
        ("Hazardous / Special Handling", "Hazardous / Special Handling"),
    ]

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    original_label = models.CharField(max_length=50)
    corrected_label = models.CharField(max_length=50, choices=CATEGORY_CHOICES)
    confidence = models.FloatField()
    image = models.ImageField(upload_to="ai_waste/feedback/%Y/%m/", null=True, blank=True)
    include_in_training = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.original_label} → {self.corrected_label}"
