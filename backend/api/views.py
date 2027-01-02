from django.contrib.auth.models import User
from django.db.models import Count, Q, Sum
from rest_framework import generics, permissions, viewsets
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from django.db.models.functions import TruncDate
from django.utils.dateparse import parse_date

from compliance.models import ComplianceCheck, CollectionWasteItem
from households.models import Household
from scheduling.models import WardSchedule

from .chat import chat  # noqa: F401  (re-exported: urls.py imports it from here)
from .models import Item, UserProfile
from .serializers import ItemSerializer, RegisterSerializer
from .permissions import IsAdmin

@api_view(["GET"])
def health_check(request):
    """Hit this first to confirm frontend <-> backend wiring works."""
    return Response({"status": "ok", "message": "backend is alive"})

@api_view(["GET"])
@permission_classes([permissions.IsAuthenticated])
def me(request):
    profile, _ = UserProfile.objects.get_or_create(
        user=request.user,
        defaults={"role": "resident"},
    )

    if request.user.is_staff or request.user.is_superuser:
        role = "admin"
    else:
        role = profile.role

    return Response({
        "id": request.user.id,
        "username": request.user.username,
        "email": request.user.email,
        "is_staff": request.user.is_staff,
        "is_superuser": request.user.is_superuser,
        "role": role,
    })


class RegisterView(generics.CreateAPIView):
    permission_classes = [permissions.AllowAny]
    serializer_class = RegisterSerializer


class ItemViewSet(viewsets.ModelViewSet):
    """
    Gives you GET/POST /api/items/ and GET/PUT/PATCH/DELETE /api/items/<id>/
    for free. Copy this pattern for every other model you add.
    """
    serializer_class = ItemSerializer
    permission_classes = [permissions.IsAuthenticatedOrReadOnly]

    def get_queryset(self):
        return Item.objects.all().order_by("-created_at")

    def perform_create(self, serializer):
        serializer.save(owner=self.request.user)


@api_view(["GET"])
@permission_classes([AllowAny])
def public_stats(request):
    """
    GET /api/stats/summary/
    Aggregate-only numbers, safe to show on a logged-out marketing page.
    Never returns anything tied to an individual household.
    """
    total_households = Household.objects.count()
    active_wards = WardSchedule.objects.values("ward_number").distinct().count()
    total_weight_kg = ComplianceCheck.objects.aggregate(total=Sum("weight_kg"))["total"] or 0

    reviewed_checks = ComplianceCheck.objects.exclude(status="pending_review")
    reviewed_count = reviewed_checks.count()
    compliant_count = reviewed_checks.filter(status="compliant").count()
    compliance_rate = round((compliant_count / reviewed_count) * 100) if reviewed_count > 0 else None

    return Response({
        "total_households": total_households,
        "active_wards": active_wards,
        "total_weight_kg": float(total_weight_kg),
        "compliance_rate": compliance_rate,  # None if nothing reviewed yet; the frontend handles that
    })


@api_view(["GET"])
@permission_classes([permissions.IsAdminUser])
def ward_compliance_stats(request):
    """GET /api/ward-stats/ — staff-only per-ward compliance + waste-type breakdown."""
    stats = (
        ComplianceCheck.objects.exclude(status="pending_review")
        .values("household__ward_number")
        .annotate(
            total=Count("id"),
            compliant=Count("id", filter=Q(status="compliant")),
            non_compliant=Count("id", filter=Q(status="non_compliant")),
            organic=Count("id", filter=Q(waste_type="organic")),
            dry=Count("id", filter=Q(waste_type="dry")),
            both=Count("id", filter=Q(waste_type="both")),
            total_weight_kg=Sum("weight_kg"),
        )
        .order_by("household__ward_number")
    )
    results = [
        {
            "ward_number": s["household__ward_number"],
            "total": s["total"],
            "compliant": s["compliant"],
            "non_compliant": s["non_compliant"],
            "compliance_rate": round((s["compliant"] / s["total"]) * 100) if s["total"] else None,
            "organic": s["organic"], "dry": s["dry"], "both": s["both"],
            "total_weight_kg": float(s["total_weight_kg"] or 0),
        }
        for s in stats
    ]
    return Response(results)

@api_view(["GET"])
@permission_classes([permissions.IsAdminUser])
def ward_analytics(request):
    start = request.query_params.get("start_date")
    end = request.query_params.get("end_date")
    start_date = parse_date(start) if start else None
    end_date = parse_date(end) if end else None
    if start and not start_date:
        return Response({"detail": "Invalid start_date."}, status=400)
    if end and not end_date:
        return Response({"detail": "Invalid end_date."}, status=400)
    if start_date and end_date and start_date > end_date:
        return Response({"detail": "start_date cannot be after end_date."}, status=400)
    checks = ComplianceCheck.objects.exclude(status="pending_review")
    if start_date:
        checks = checks.filter(checked_at__date__gte=start_date)
    if end_date:
        checks = checks.filter(checked_at__date__lte=end_date)
    ward_data = {
        row["household__ward_number"]: row
        for row in checks.values("household__ward_number").annotate(
            total=Count("id"),
            compliant=Count("id", filter=Q(status="compliant")),
            non_compliant=Count("id", filter=Q(status="non_compliant")),
            total_weight=Sum("weight_kg"),
        )
    }
    wards = []
    for number in range(1, 30):
        row = ward_data.get(number, {})
        total = row.get("total", 0)
        compliant = row.get("compliant", 0)
        wards.append({
            "ward_number": number,
            "total": total,
            "compliant": compliant,
            "non_compliant": row.get("non_compliant", 0),
            "compliance_rate": round(compliant / total * 100) if total else None,
            "total_weight_kg": float(row.get("total_weight") or 0),
        })
    summary = checks.aggregate(
        total=Count("id"),
        compliant=Count("id", filter=Q(status="compliant")),
        non_compliant=Count("id", filter=Q(status="non_compliant")),
        total_weight=Sum("weight_kg"),
    )
    trends = [
        {
            "date": row["day"].isoformat(),
            "collections": row["collections"],
            "weight_kg": float(row["weight"] or 0),
        }
        for row in checks.annotate(day=TruncDate("checked_at"))
        .values("day")
        .annotate(collections=Count("id"), weight=Sum("weight_kg"))
        .order_by("day")
    ]
    categories = [
        {
            "category": row["category"],
            "weight_kg": float(row["weight"] or 0),
            "collections": row["collections"],
        }
        for row in CollectionWasteItem.objects.filter(compliance_check__in=checks)
        .values("category")
        .annotate(weight=Sum("weight_kg"), collections=Count("compliance_check", distinct=True))
        .order_by("-weight")
    ]
    total = summary["total"]
    return Response({
        "summary": {
            "total_collections": total,
            "compliant": summary["compliant"],
            "non_compliant": summary["non_compliant"],
            "compliance_rate": round(summary["compliant"] / total * 100) if total else None,
            "total_weight_kg": float(summary["total_weight"] or 0),
        },
        "wards": wards,
        "trends": trends,
        "categories": categories,
    })

@api_view(["GET"])
@permission_classes([IsAdmin])
def staff_users(request):
    """GET /api/staff-users/ - list collector accounts for route assignment."""

    collectors = (
        User.objects
        .filter(
            profile__role="collector",
            is_staff=False,
            is_superuser=False,
        )
        .order_by("username")
    )

    return Response([
        {
            "id": user.id,
            "username": user.username,
        }
        for user in collectors
    ])