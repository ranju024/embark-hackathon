import json
from decimal import Decimal, InvalidOperation
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from rest_framework import serializers

from households.models import Household
from core.waste_categories import WASTE_CATEGORY_CHOICES
from .models import ComplianceCheck, CollectionWasteItem, ComplianceCheckPhoto

MAX_PHOTOS = 5
MAX_PHOTO_BYTES = 10 * 1024 * 1024
CATEGORY_LABELS = dict(WASTE_CATEGORY_CHOICES)

class ComplianceCheckSerializer(serializers.ModelSerializer):
    household_id = serializers.IntegerField(write_only=True, required=False)
    qr_code = serializers.CharField(write_only=True, required=False)
    categories = serializers.CharField(write_only=True)
    waste_items = serializers.SerializerMethodField()

    photos = serializers.ListField(
        child=serializers.ImageField(),
        write_only=True,
        allow_empty=False,
        max_length=MAX_PHOTOS,
    )
    photo = serializers.ImageField(read_only=True)
    photo_urls = serializers.SerializerMethodField()

    household_display = serializers.CharField(source="household", read_only=True)
    ward_number = serializers.IntegerField(source="household.ward_number", read_only=True)
    house_number = serializers.CharField(source="household.house_number", read_only=True)
    owner_name = serializers.CharField(source="household.owner_name", read_only=True)
    collector_username = serializers.CharField(source="collector.username", read_only=True, allow_null=True)

    class Meta:
        model = ComplianceCheck
        fields = [
            "id", "household_id", "qr_code", "household_display",
            "ward_number", "house_number", "owner_name",
            "collector_username", "photo", "photos", "photo_urls",
            "categories", "waste_items", "weight_kg", "status",
            "notes", "checked_at",
        ]
        read_only_fields = ["checked_at", "status", "collector_username", "weight_kg"]

    def get_waste_items(self, obj):
        return [
            {"category": item.category, "weight_kg": str(item.weight_kg)}
            for item in obj.waste_items.all()
        ]

    def get_photo_urls(self, obj):
        request = self.context.get("request")

        def absolute(file):
            return request.build_absolute_uri(file.url) if request else file.url

        urls = [absolute(photo.image) for photo in obj.photos.all()]
        return urls or ([absolute(obj.photo)] if obj.photo else [])

    def validate_photos(self, photos):
        if any(photo.size > MAX_PHOTO_BYTES for photo in photos):
            raise serializers.ValidationError("Each photo must be under 10 MB.")
        return photos

    def validate(self, attrs):
        household_id = attrs.pop("household_id", None)
        qr_code = (attrs.pop("qr_code", "") or "").strip()

        if household_id is None and not qr_code:
            raise serializers.ValidationError("Choose a household first.")

        try:
            household = (
                Household.objects.get(pk=household_id)
                if household_id is not None
                else Household.objects.get(qr_code=qr_code)
            )
        except (Household.DoesNotExist, DjangoValidationError, ValueError):
            raise serializers.ValidationError("No household found.")

        try:
            items = json.loads(attrs.pop("categories"))
        except (TypeError, ValueError):
            raise serializers.ValidationError({"categories": "Invalid category data."})

        if not isinstance(items, list) or not items:
            raise serializers.ValidationError({"categories": "Add at least one waste category."})

        seen = set()
        validated_items = []
        total = Decimal("0")

        for item in items:
            if not isinstance(item, dict):
                raise serializers.ValidationError({"categories": "Invalid category entry."})

            category = item.get("category")
            if category not in CATEGORY_LABELS:
                raise serializers.ValidationError({"categories": f"Invalid category: {category}."})

            if category in seen:
                raise serializers.ValidationError({"categories": f"{category} was added more than once."})
            seen.add(category)

            try:
                weight = Decimal(str(item.get("weight_kg")))
            except (InvalidOperation, TypeError, ValueError):
                raise serializers.ValidationError({"categories": f"Enter a valid weight for {category}."})

            if not weight.is_finite() or weight <= 0 or weight.as_tuple().exponent < -2 or weight > Decimal("9999.99"):
                raise serializers.ValidationError({"categories": f"Enter a valid weight above 0 for {category}, with at most 2 decimal places."})

            validated_items.append({"category": category, "weight_kg": weight})
            total += weight

        if total > Decimal("9999.99"):
            raise serializers.ValidationError({"categories": "Total weight cannot exceed 9999.99 kg."})

        attrs["household"] = household
        attrs["waste_items_data"] = validated_items
        attrs["total_weight"] = total
        return attrs

    def create(self, validated_data):
        photos = validated_data.pop("photos")
        items = validated_data.pop("waste_items_data")
        total = validated_data.pop("total_weight")

        with transaction.atomic():
            check = ComplianceCheck.objects.create(
                photo="",
                waste_type=None,
                weight_kg=total,
                **validated_data,
            )

            for item in items:
                CollectionWasteItem.objects.create(compliance_check=check, **item)

            photo_rows = [
                ComplianceCheckPhoto.objects.create(compliance_check=check, image=photo)
                for photo in photos
            ]
            check.photo = photo_rows[0].image.name
            check.save(update_fields=["photo"])

        return check
