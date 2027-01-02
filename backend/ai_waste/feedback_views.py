from PIL import Image, UnidentifiedImageError
from rest_framework.views import APIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.parsers import MultiPartParser, FormParser
from rest_framework.response import Response
from rest_framework import status

from .models import WasteFeedback

LABELS = {
    "Cardboard", "Food Organics", "Glass", "Metal",
    "Miscellaneous Trash", "Paper", "Plastic",
    "Textile Trash", "Vegetation",
}

MAX_IMAGE_SIZE = 8 * 1024 * 1024
MAX_IMAGE_PIXELS = 25_000_000


class WasteFeedbackView(APIView):
    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser]

    def post(self, request):
        original = request.data.get("original_label")
        corrected = request.data.get("corrected_label")
        confidence = request.data.get("confidence")
        include_image = request.data.get("include_in_training") == "true"
        image = request.FILES.get("image")

        if original not in LABELS:
            return Response({"detail": "Invalid original prediction."}, status=400)

        valid_labels = dict(WasteFeedback.CATEGORY_CHOICES)
        if corrected not in valid_labels:
            return Response({"detail": "Invalid corrected category."}, status=400)

        try:
            confidence = float(confidence)
            if not 0 <= confidence <= 100:
                raise ValueError
        except (TypeError, ValueError):
            return Response({"detail": "Invalid confidence value."}, status=400)

        if include_image and not image:
            return Response({"detail": "Upload the image to include it in training."}, status=400)

        if include_image:
            if image.size > MAX_IMAGE_SIZE:
                return Response({"detail": "Image must be 8 MB or smaller."}, status=400)

            try:
                with Image.open(image) as uploaded:
                    if uploaded.width * uploaded.height > MAX_IMAGE_PIXELS:
                        return Response({"detail": "Image dimensions are too large."}, status=400)
                    uploaded.verify()
                image.seek(0)
            except (UnidentifiedImageError, OSError, Image.DecompressionBombError):
                return Response({"detail": "Please upload a valid image."}, status=400)

        feedback = WasteFeedback.objects.create(
            user=request.user,
            original_label=original,
            corrected_label=corrected,
            confidence=confidence,
            image=image if include_image else None,
            include_in_training=include_image,
        )

        return Response({
            "message": "Feedback submitted successfully.",
            "id": feedback.id,
        }, status=status.HTTP_201_CREATED)