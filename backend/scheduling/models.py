from django.core.exceptions import ValidationError
from django.core.validators import MinValueValidator, MaxValueValidator
from django.contrib.auth.models import User
from django.db import models
from django.db.models import Q

class WardSchedule(models.Model):
    DAYS_OF_WEEK = [
        (0, "Monday"), (1, "Tuesday"), (2, "Wednesday"),
        (3, "Thursday"), (4, "Friday"), (5, "Saturday"),
        (6, "Sunday"),
    ]
    ward_number = models.PositiveIntegerField(validators=[MinValueValidator(1), MaxValueValidator(29)], unique=True)
    pickup_day = models.SmallIntegerField(choices=DAYS_OF_WEEK)
    pickup_time = models.TimeField()
    def __str__(self):
        return f"Ward {self.ward_number} — {self.get_pickup_day_display()} -> {self.pickup_time}"

class ScheduleNotice(models.Model):
    NOTICE_TYPES = [
        ("holiday", "Holiday — No Pickup"),
        ("delay", "Delayed Pickup"),
    ]
    ward_number = models.PositiveIntegerField(validators=[MinValueValidator(1), MaxValueValidator(29)], null=True, blank=True)
    date = models.DateField()
    notice_type = models.CharField(max_length=10, choices=NOTICE_TYPES)
    delayed_to_time = models.TimeField(null=True, blank=True)
    reason = models.CharField(max_length=200, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    def clean(self):
        if self.notice_type == "delay" and not self.delayed_to_time:
            raise ValidationError({"delayed_to_time": "This field is required when notice type is delay."})
        if self.notice_type == "holiday" and self.delayed_to_time:
            raise ValidationError({"delayed_to_time": "This field should not be set when notice type is holiday."})
    def __str__(self):
        scope = f"Ward {self.ward_number}" if self.ward_number else "All wards"
        return f"{scope} — {self.notice_type} on {self.date}"

class CollectorRoute(models.Model):
    STATUS_CHOICES = [
        ("assigned", "Assigned"),
        ("in_progress", "In Progress"),
        ("completed", "Completed"),
        ("missed", "Missed"),
    ]
    ward_number = models.PositiveIntegerField(validators=[MinValueValidator(1), MaxValueValidator(29)])
    collector = models.ForeignKey(User, on_delete=models.CASCADE, related_name="collector_routes")
    date = models.DateField()
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default="assigned")
    notes = models.CharField(max_length=300, blank=True)
    is_sharing_location = models.BooleanField(default=False)
    current_lat = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    current_lng = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    last_location_update = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    completed_at = models.DateTimeField(null=True, blank=True)
    class Meta:
        ordering = ["-date", "ward_number", "-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["ward_number", "date"],
                condition=Q(status__in=["assigned", "in_progress"]),
                name="unique_active_ward_route_per_day",
            )
        ]
    def __str__(self):
        return f"Ward {self.ward_number} — {self.collector.username} on {self.date} ({self.status})"

class RouteLocationSession(models.Model):
    route = models.ForeignKey(CollectorRoute, on_delete=models.CASCADE, related_name="location_sessions")
    started_at = models.DateTimeField(auto_now_add=True)
    ended_at = models.DateTimeField(null=True, blank=True)
    class Meta:
        ordering = ["started_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["route"],
                condition=Q(ended_at__isnull=True),
                name="one_active_location_session_per_route",
            )
        ]
    def __str__(self):
        return f"Location session for route {self.route_id}"

class RouteNotification(models.Model):
    NOTIFICATION_TYPES = [
        ("assigned", "Route Assigned"),
        ("reassigned", "Route Reassigned"),
        ("cancelled", "Route Cancelled"),
    ]
    collector = models.ForeignKey(User, on_delete=models.CASCADE, related_name="route_notifications")
    route = models.ForeignKey(CollectorRoute, on_delete=models.CASCADE, related_name="notifications")
    notification_type = models.CharField(max_length=20, choices=NOTIFICATION_TYPES)
    message = models.CharField(max_length=300)
    is_read = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    class Meta:
        ordering = ["-created_at"]
    def __str__(self):
        return f"{self.collector.username} — {self.notification_type}"
