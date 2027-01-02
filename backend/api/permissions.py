from rest_framework.permissions import BasePermission


def is_admin(user):
    return bool(
        user
        and user.is_authenticated
        and (user.is_staff or user.is_superuser)
    )


def is_collector(user):
    if not user or not user.is_authenticated:
        return False

    if is_admin(user):
        return False

    profile = getattr(user, "profile", None)
    return bool(profile and profile.role == "collector")


class IsAdmin(BasePermission):
    def has_permission(self, request, view):
        return is_admin(request.user)


class IsCollector(BasePermission):
    def has_permission(self, request, view):
        return is_collector(request.user)


class IsCollectorOrAdmin(BasePermission):
    def has_permission(self, request, view):
        return is_admin(request.user) or is_collector(request.user)