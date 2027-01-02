
from PIL import Image, UnidentifiedImageError
from rest_framework.views import APIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.parsers import MultiPartParser, FormParser
from rest_framework.response import Response
from rest_framework import status

from .classifier import classify_waste
from .ai_service import generate_guidance

MAX_IMAGE_SIZE = 8 * 1024 * 1024
MAX_IMAGE_PIXELS = 25_000_000

class WasteClassificationView(APIView):
    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser]

    def post(self, request):
        image = request.FILES.get("image")

        if not image:
            return Response({"detail": "Please upload an image."}, status=status.HTTP_400_BAD_REQUEST)

        if image.size > MAX_IMAGE_SIZE:
            return Response({"detail": "Image must be 8 MB or smaller."}, status=status.HTTP_400_BAD_REQUEST)

        try:
            with Image.open(image) as uploaded:
                if uploaded.width * uploaded.height > MAX_IMAGE_PIXELS:
                    return Response({"detail": "Image dimensions are too large."}, status=status.HTTP_400_BAD_REQUEST)
                uploaded.verify()

            image.seek(0)
            classifier_result = classify_waste(image)

        except (UnidentifiedImageError, OSError, Image.DecompressionBombError):
            return Response({"detail": "Please upload a valid image."}, status=status.HTTP_400_BAD_REQUEST)
        except FileNotFoundError:
            return Response({"detail": "AI model files are not installed."}, status=status.HTTP_503_SERVICE_UNAVAILABLE)

        assessment = generate_guidance(classifier_result, image)

        return Response({
            "prediction": {
                "category": assessment["category"],
                "label": assessment["category"],
            },
            "guidance": {
                "bin_color": assessment["bin_color"],
                "bin_label": assessment["bin_label"],
                "instructions": assessment["instructions"],
            },
            "needs_manual_check": assessment["needs_manual_check"],
            "disclaimer": "AI suggestions may not always be accurate. Check waste manually before disposal.",
            "feedback": {
                "original_label": classifier_result["prediction"]["label"],
                "confidence": classifier_result["prediction"]["confidence"],
            },
        })
