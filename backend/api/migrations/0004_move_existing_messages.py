from django.db import migrations


def move_existing_messages(apps, schema_editor):
    ChatMessage = apps.get_model("api", "ChatMessage")
    ChatConversation = apps.get_model("api", "ChatConversation")

    user_ids = ChatMessage.objects.values_list("user_id", flat=True).distinct()

    for user_id in user_ids:
        messages = ChatMessage.objects.filter(user_id=user_id).order_by("id")
        first_message = messages.filter(role="user").first()

        title = (
            first_message.content[:77] + "..."
            if first_message and len(first_message.content) > 80
            else first_message.content if first_message
            else "Previous conversation"
        )

        conversation = ChatConversation.objects.create(
            user_id=user_id,
            title=title
        )

        messages.update(conversation=conversation)


class Migration(migrations.Migration):
    dependencies = [
        ("api", "0003_chatconversation"),
    ]

    operations = [
        migrations.RunPython(
            move_existing_messages,
            migrations.RunPython.noop
        ),
    ]