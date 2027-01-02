from django.urls import path
from .views import WasteClassificationView
from .feedback_views import WasteFeedbackView

urlpatterns = [
    path("ai/waste-classify/", WasteClassificationView.as_view(), name="waste-classify"),
    path("ai/waste-feedback/", WasteFeedbackView.as_view(), name="waste-feedback"),
]