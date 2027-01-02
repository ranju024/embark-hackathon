from django.db import transaction
from django.shortcuts import get_object_or_404

from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.parsers import (
    FormParser,
    JSONParser,
    MultiPartParser,
)
from rest_framework.response import Response

from api.permissions import IsAdmin, IsCollector

from .models import ComplianceCheck
from .serializers import ComplianceCheckSerializer


class ComplianceCheckViewSet(
    mixins.CreateModelMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    serializer_class = ComplianceCheckSerializer
    parser_classes = [
        MultiPartParser,
        FormParser,
        JSONParser,
    ]

    def get_permissions(self):
        if self.action == "create":
            return [IsCollector()]

        if self.action in ["list", "retrieve", "review"]:
            return [IsAdmin()]

        return [IsAdmin()]

    def get_queryset(self):
        queryset = (
            ComplianceCheck.objects
            .select_related("household", "collector")
            .prefetch_related("photos", "waste_items")
            .order_by("-checked_at", "-id")
        )

        params = self.request.query_params

        if params.get("status"):
            queryset = queryset.filter(
                status=params["status"]
            )

        if params.get("household"):
            try:
                queryset = queryset.filter(
                    household_id=int(params["household"])
                )
            except ValueError:
                return queryset.none()

        if params.get("household_qr"):
            queryset = queryset.filter(
                household__qr_code=params["household_qr"]
            )

        if params.get("limit"):
            try:
                limit = max(
                    1,
                    min(int(params["limit"]), 100),
                )
                queryset = queryset[:limit]
            except ValueError:
                pass

        return queryset

    def perform_create(self, serializer):
        # Never accept collector identity from frontend input.
        # The authenticated account determines the submitting collector.
        serializer.save(
            collector=self.request.user,
            status="pending_review",
        )

    @action(detail=True, methods=["patch"])
    def review(self, request, pk=None):
        new_status = request.data.get("status")

        if new_status not in [
            "compliant",
            "non_compliant",
        ]:
            return Response(
                {
                    "detail": (
                        "Status must be 'compliant' "
                        "or 'non_compliant'."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        reviewer_notes = (
            request.data.get("notes") or ""
        ).strip()

        with transaction.atomic():
            check = get_object_or_404(
                ComplianceCheck.objects.select_for_update(),
                pk=pk,
            )

            if check.status != "pending_review":
                return Response(
                    {
                        "detail": (
                            "This check has already "
                            "been reviewed."
                        )
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )

            check.status = new_status

            if reviewer_notes:
                combined_notes = (
                    f"{check.notes} | Reviewer: {reviewer_notes}"
                    if check.notes
                    else f"Reviewer: {reviewer_notes}"
                )
                check.notes = combined_notes[:300]

            check.save()

        # Existing GreenPoints post_save signal runs on this save.
        return Response(
            self.get_serializer(check).data
        )