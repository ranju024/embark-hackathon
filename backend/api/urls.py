from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import health_check, RegisterView, ItemViewSet, me, public_stats, ward_compliance_stats, staff_users, ward_analytics
from .chat import chat, conversations

router = DefaultRouter()
router.register(r"items", ItemViewSet, basename="item")

urlpatterns = [
    path("health/", health_check, name="health_check"),
    path("auth/register/", RegisterView.as_view(), name="register"),
    path("auth/me/", me, name="me"),
    path("chat/", chat, name="chat"),
    path("chat/conversations/", conversations, name="chat-conversations"),
    path("", include(router.urls)),
    path("stats/summary/", public_stats, name="public-stats"),
    path("ward-stats/", ward_compliance_stats, name="ward-compliance-stats"),
    path("staff-users/", staff_users, name="staff-users"),
    path("ward-analytics/", ward_analytics, name="ward-analytics"),
]
