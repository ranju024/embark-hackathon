from datetime import date as date_cls
from django.db.models import Q
from django.utils import timezone
from rest_framework import viewsets, permissions
from rest_framework.decorators import action
from rest_framework.response import Response
from api.permissions import IsAdmin, IsCollector
from .models import WardSchedule, ScheduleNotice, CollectorRoute
from .serializers import WardScheduleSerializer, ScheduleNoticeSerializer, CollectorRouteSerializer


class WardScheduleViewSet(viewsets.ModelViewSet):
    queryset = WardSchedule.objects.all()
    serializer_class = WardScheduleSerializer

    def get_permissions(self):
        if self.action in ["create", "update", "partial_update", "destroy"]:
            return [IsAdmin()]
        return [permissions.IsAuthenticatedOrReadOnly()]


class ScheduleNoticeViewSet(viewsets.ModelViewSet):
    queryset = ScheduleNotice.objects.all()
    serializer_class = ScheduleNoticeSerializer

    def get_permissions(self):
        if self.action in ["create", "update", "partial_update", "destroy"]:
            return [IsAdmin()]
        return [permissions.IsAuthenticatedOrReadOnly()]

    def get_queryset(self):
        queryset = ScheduleNotice.objects.all()
        ward = self.request.query_params.get("ward")
        if ward:
            queryset = queryset.filter(Q(ward_number=ward) | Q(ward_number__isnull=True))
        return queryset

    @action(detail=False, methods=["get"])
    def effective(self, request):
        ward = request.query_params.get("ward")
        date_str = request.query_params.get("date", date_cls.today())
        if not ward:
            return Response({"error": "ward is required"}, status=400)

        try:
            schedule = WardSchedule.objects.get(ward_number=ward)
        except WardSchedule.DoesNotExist:
            return Response({"error": "No schedule found for this ward"}, status=404)

        notice = ScheduleNotice.objects.filter(date=date_str).filter(
            Q(ward_number=ward) | Q(ward_number__isnull=True)
        ).first()

        if notice and notice.notice_type == "holiday":
            return Response({"status": "no_pickup", "reason": notice.reason})
        if notice and notice.notice_type == "delay":
            return Response({"status": "delayed", "time": notice.delayed_to_time, "reason": notice.reason})
        return Response({"status": "normal", "time": schedule.pickup_time})


class CollectorRouteViewSet(viewsets.ModelViewSet):
    serializer_class = CollectorRouteSerializer
    queryset = CollectorRoute.objects.select_related("collector").order_by("-date")

    def get_permissions(self):
        if self.action == "mine":
            return [permissions.IsAuthenticated()]
        if self.action in ["start_sharing", "stop_sharing", "update_location", "complete"]:
            return [IsCollector()]
        return [IsAdmin()]

    @action(detail=True, methods=["post"])
    def start_sharing(self, request, pk=None):
        route = self.get_object()
        if route.collector_id != request.user.id:
            return Response({"detail": "This route is not assigned to you."}, status=403)
        if route.status in ["completed", "missed"]:
            return Response({"detail": "This route is no longer active."}, status=400)

        route.status = "in_progress"
        route.is_sharing_location = True
        route.save(update_fields=["status", "is_sharing_location"])
        return Response(CollectorRouteSerializer(route).data)

    @action(detail=True, methods=["post"])
    def stop_sharing(self, request, pk=None):
        route = self.get_object()
        if route.collector_id != request.user.id:
            return Response({"detail": "This route is not assigned to you."}, status=403)

        route.is_sharing_location = False
        route.current_lat = None
        route.current_lng = None
        route.last_location_update = None
        route.save(update_fields=["is_sharing_location", "current_lat", "current_lng", "last_location_update"])
        return Response(CollectorRouteSerializer(route).data)
    
    @action(detail=True, methods=["post"])
    def complete(self, request, pk=None):
        route = self.get_object()
        if route.collector_id != request.user.id:
            return Response({"detail": "This route is not assigned to you."}, status=403)
        if route.status not in ["assigned", "in_progress"]:
            return Response({"detail": "This route cannot be completed."}, status=400)
        route.status = "completed"
        route.completed_at = timezone.now()
        route.is_sharing_location = False
        route.current_lat = None
        route.current_lng = None
        route.last_location_update = None
        route.save(update_fields=["status", "completed_at", "is_sharing_location", "current_lat", "current_lng", "last_location_update"])
        return Response(CollectorRouteSerializer(route).data)

    @action(detail=True, methods=["post"])
    def mark_status(self, request, pk=None):
        route = self.get_object()
        new_status = request.data.get("status")
        if new_status not in dict(CollectorRoute.STATUS_CHOICES):
            return Response({"detail": "Invalid status."}, status=400)

        route.status = new_status
        if new_status == "completed":
            route.completed_at = timezone.now()
        if new_status in ["completed", "missed"]:
            route.is_sharing_location = False
            route.current_lat = None
            route.current_lng = None
            route.last_location_update = None

        route.save()
        return Response(CollectorRouteSerializer(route).data)

    @action(detail=True, methods=["post"])
    def update_location(self, request, pk=None):
        route = self.get_object()
        if route.collector_id != request.user.id:
            return Response({"detail": "Only the assigned collector can update this route."}, status=403)
        if not route.is_sharing_location or route.status not in ["assigned", "in_progress"]:
            return Response({"detail": "Location sharing is not active."}, status=400)

        lat = request.data.get("current_lat")
        lng = request.data.get("current_lng")
        if lat is None or lng is None:
            return Response({"detail": "current_lat and current_lng are required."}, status=400)

        try:
            lat, lng = float(lat), float(lng)
            if not (-90 <= lat <= 90 and -180 <= lng <= 180):
                raise ValueError
        except (TypeError, ValueError):
            return Response({"detail": "Invalid coordinates."}, status=400)

        route.current_lat = lat
        route.current_lng = lng
        route.last_location_update = timezone.now()
        route.save(update_fields=["current_lat", "current_lng", "last_location_update"])
        return Response(CollectorRouteSerializer(route).data)

    @action(detail=False, methods=["get"])
    def mine(self, request):
        today = timezone.localdate()
        profile = getattr(request.user, "profile", None)

        if request.user.is_staff or request.user.is_superuser or (profile and profile.role == "collector"):
            routes = CollectorRoute.objects.filter(collector=request.user, date=today).order_by("ward_number")
            return Response(CollectorRouteSerializer(routes, many=True).data)

        household = getattr(request.user, "household", None)
        if household is None:
            return Response(None)

        route = CollectorRoute.objects.filter(
            ward_number=household.ward_number,
            date=today,
            status="in_progress",
            is_sharing_location=True,
        ).first()

        return Response(CollectorRouteSerializer(route).data if route else None)