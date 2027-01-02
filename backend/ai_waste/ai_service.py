import base64
import json
import logging
import os
import re

from groq import Groq

logger = logging.getLogger(__name__)

GROQ_MODEL = os.getenv("GROQ_MODEL", "qwen/qwen3.8-27b")

BIN_RULES = {
    "Cardboard": ("Blue", "Dry recyclables"),
    "Paper": ("Blue", "Dry recyclables"),
    "Metal": ("Blue", "Dry recyclables"),
    "Plastic": ("Red", "Plastic and residual waste"),
    "Miscellaneous Trash": ("Red", "Residual waste"),
    "Textile Trash": ("Red (if unusable)", "Textile and residual waste"),
    "Food Organics": ("Green", "Organic waste"),
    "Vegetation": ("Green", "Organic waste"),
    "Glass": ("Black", "Glass and special-handling waste"),
    "Hazardous / Special Handling": ("Black", "Hazardous and special-handling waste"),
}

FALLBACK = {
    "category": "Uncertain",
    "bin_color": "Manual check",
    "bin_label": "Check before disposal",
    "instructions": "The waste could not be identified reliably. Keep it separate until its material and safe disposal method are confirmed.",
    "needs_manual_check": True,
}

SYSTEM_PROMPT = """
You are the visual waste identification assistant for Waste Warriors.

Inspect the uploaded image yourself. The supplied classifier result is
only a reference. Identify the visible waste independently.

Allowed categories:
Cardboard, Food Organics, Glass, Metal, Miscellaneous Trash,
Paper, Plastic, Textile Trash, Vegetation,
Hazardous / Special Handling, Uncertain.

Identification rules:
- Batteries, chemicals, acids, medical waste and electronic waste
  belong to Hazardous / Special Handling.
- Glass objects belong to Glass.
- Visible clothing, fabric and shoes belong to Textile Trash.
- Food scraps belong to Food Organics.
- Leaves and garden waste belong to Vegetation.
- Identify plastic bottles and containers as Plastic.
- If the image is unclear or the material cannot be identified,
  use Uncertain.

Handling rules:
- Never assume textiles are unusable based on appearance.
  Recommend reuse, repair or donation first.
- For broken glass, advise avoiding direct contact and using
  a rigid puncture-resistant container.
- For batteries, chemicals and medical waste, advise keeping
  them separate from ordinary household waste.
- For plastic containers, recommend emptying and rinsing them.
- For food scraps, recommend separating them from other waste.
- Do not invent municipal rules or collection facilities.
- Do not mention bins, bin colours or bin assignments.
- Give practical instructions based on the actual image.
- If uncertain, recommend manual checking.

- Do not recommend alternative bin systems or recycling streams.
  Follow the project's assigned bin system.
- Do not repeat the same advice in multiple sentences.
- For broken glass, explain how to collect, wrap and contain
  fragments safely before disposal.
- For plastic bottles, explain emptying, rinsing and preparation
  without suggesting a different bin or recycling stream.
- For textiles, avoid repeating reuse and repair recommendations.
  Explain disposal only when the item is confirmed unusable.
- Complete all handling instructions. Never leave safety advice
  unfinished.

HANDLING GUIDANCE QUALITY:
- Give specific, actionable instructions for the visible item.
- Explain how to prepare the item before disposal.
- Mention materials that must be separated from it.
- Include relevant safety precautions.
- Explain suitable reuse, recycling or composting options.
- Avoid vague or generic instructions.
- Do not give composting instructions for every organic item.
- Keep guidance informative and around 40-70 words.

Return valid JSON only:
{
  "category": "one allowed category",
  "instructions": "practical handling instructions without bin references",
  "needs_manual_check": false
}

Never mention classifiers, AI models, confidence scores or internal processing.
Keep instructions simple and under 80 words.
"""

def generate_guidance(classification, image):
    if not os.getenv("GROQ_API_KEY"):
        return FALLBACK

    try:
        image.seek(0)
        encoded = base64.b64encode(image.read()).decode("utf-8")
        mime = image.content_type or "image/jpeg"

        response = Groq(api_key=os.getenv("GROQ_API_KEY")).chat.completions.create(
            model=GROQ_MODEL,
            messages=[
                {"role": "system", "content": SYSTEM_PROMPT},
                {"role": "user", "content": [
                    {
                        "type": "text",
                        "text": f"Reference only: {json.dumps(classification)}. Identify this waste and provide handling instructions without mentioning bins."
                    },
                    {
                        "type": "image_url",
                        "image_url": {"url": f"data:{mime};base64,{encoded}"}
                    },
                ]},
            ],
            temperature=0.2,
            max_completion_tokens=250,
            response_format={"type": "json_object"},
        )

        result = json.loads(response.choices[0].message.content)
        category = result.get("category")

        if category not in BIN_RULES:
            return FALLBACK

        color, label = BIN_RULES[category]
        instructions = result.get("instructions", "").strip()

        # Remove accidental bin instructions generated by AI.
        instructions = re.sub(
            r"\b(?:place|put|throw|dispose|discard|use|keep)\b"
            r".{0,120}\b(?:bin|bins|container|containers)\b"
            r".{0,100}(?:[.!?]|$)",
            "",
            instructions,
            flags=re.IGNORECASE,
        ).strip()

        instructions = re.sub(r"\s+", " ", instructions)

        if not instructions:
            return FALLBACK

        if category == "Textile Trash":
            bin_instruction = (
                "Consider repairing, reusing or donating this textile first. "
                "Use the Red bin only if it is unusable."
            )
        else:
            bin_instruction = f"Place this waste in the {color} bin ({label})."

        return {
            "category": category,
            "bin_color": color,
            "bin_label": label,
            "instructions": f"{bin_instruction} {instructions}",
            "needs_manual_check": (
                category == "Textile Trash"
                or bool(result.get("needs_manual_check", False))
            ),
        }

    except Exception:
        logger.warning("Visual waste guidance failed.", exc_info=True)
        return FALLBACK
