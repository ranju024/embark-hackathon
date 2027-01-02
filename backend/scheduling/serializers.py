from datetime import date as date_cls
from django.contrib.auth.models import User
from django.utils import timezone
from rest_framework import serializers
from .models import WardSchedule, ScheduleNotice, CollectorRoute, RouteLocationSession, RouteNotification


class WardScheduleSerializer(serializers.ModelSerializer):
    pickup_day_display = serializers.CharField(source="get_pickup_day_display", read_only=True)
    class Meta:
        model = WardSchedule
        fields = ["id", "ward_number", "pickup_day", "pickup_day_display", "pickup_time"]


class ScheduleNoticeSerializer(serializers.ModelSerializer):
    class Meta:
        model = ScheduleNotice
        fields = ["id", "ward_number", "date", "notice_type", "delayed_to_time", "reason", "created_at"]
        read_only_fields = ["created_at"]

    def validate(self, data):
        notice_type = data.get("notice_type", getattr(self.instance, "notice_type", None))
        delayed_to_time = data.get("delayed_to_time", getattr(self.instance, "delayed_to_time", None))
        date_value = data.get("date", getattr(self.instance, "date", None))
        if notice_type == "delay" and not delayed_to_time:
            raise serializers.ValidationError({"delayed_to_time": "This field is required when notice type is delay."})
        if notice_type == "holiday" and delayed_to_time:
            raise serializers.ValidationError({"delayed_to_time": "This field should not be set when notice type is holiday."})
        if date_value and date_value < date_cls.today():
            raise serializers.ValidationError({"date": "Notice date cannot be in the past."})
        return data


class RouteLocationSessionSerializer(serializers.ModelSerializer):
    duration_seconds = serializers.SerializerMethodField()
    class Meta:
        model = RouteLocationSession
        fields = ["id", "started_at", "ended_at", "duration_seconds"]

    def get_duration_seconds(self, obj):
        end_time = obj.ended_at or timezone.now()
        return max(0, int((end_time - obj.started_at).total_seconds()))


class CollectorRouteSerializer(serializers.ModelSerializer):
    collector_username = serializers.CharField(source="collector.username", read_only=True)
    collector = serializers.PrimaryKeyRelatedField(
        queryset=User.objects.filter(profile__role="collector", is_staff=False, is_superuser=False)
    )
    location_sessions = RouteLocationSessionSerializer(many=True, read_only=True)
    elapsed_route_seconds = serializers.SerializerMethodField()
    active_sharing_seconds = serializers.SerializerMethodField()

    class Meta:
        model = CollectorRoute
        fields = [
            "id", "ward_number", "collector", "collector_username", "date",
            "status", "notes", "is_sharing_location", "current_lat",
            "current_lng", "last_location_update", "created_at", "completed_at",
            "location_sessions", "elapsed_route_seconds", "active_sharing_seconds",
        ]
        read_only_fields = [
            "status", "is_sharing_location", "current_lat", "current_lng",
            "last_location_update", "created_at", "completed_at",
        ]

    def get_elapsed_route_seconds(self, obj):
        first_session = obj.location_sessions.order_by("started_at").first()
        if not first_session:
            return 0
        end_time = obj.completed_at or timezone.now()
        return max(0, int((end_time - first_session.started_at).total_seconds()))

    def get_active_sharing_seconds(self, obj):
        now = timezone.now()
        total = 0
        for session in obj.location_sessions.all():
            end_time = session.ended_at or now
            total += max(0, (end_time - session.started_at).total_seconds())
        return int(total)
    
class RouteNotificationSerializer(serializers.ModelSerializer):
    route_ward = serializers.IntegerField(source="route.ward_number", read_only=True)
    route_date = serializers.DateField(source="route.date", read_only=True)

    class Meta:
        model = RouteNotification
        fields = [
            "id", "route", "route_ward", "route_date",
            "notification_type", "message", "is_read", "created_at",
        ]
        read_only_fields = fields