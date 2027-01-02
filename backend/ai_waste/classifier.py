import json
from pathlib import Path

import numpy as np
import onnxruntime as ort
from PIL import Image, ImageOps
from django.conf import settings

MODEL_DIR = Path(settings.BASE_DIR) / "ai_waste" / "models"
MODEL_PATH = MODEL_DIR / "waste_classifier.onnx"
CLASSES_PATH = MODEL_DIR / "class_names.json"
CONFIDENCE_THRESHOLD = 0.55

GUIDANCE = {
    "Cardboard": {"category": "cardboard", "bin_color": "Blue", "bin_label": "Dry recyclables", "instructions": "Flatten cardboard and keep it clean and dry."},
    "Food Organics": {"category": "organic", "bin_color": "Green", "bin_label": "Organic waste", "instructions": "Separate food scraps from dry waste. Compost suitable organic materials."},
    "Glass": {"category": "glass", "bin_color": "Black", "bin_label": "Glass and special handling", "instructions": "Keep glass separate. Wrap broken glass securely in a rigid, puncture-resistant container."},
    "Metal": {"category": "metal", "bin_color": "Blue", "bin_label": "Dry recyclables", "instructions": "Empty metal containers and protect sharp edges."},
    "Paper": {"category": "paper", "bin_color": "Blue", "bin_label": "Dry recyclables", "instructions": "Keep paper clean and dry. Separate it from food and liquid waste."},
    "Plastic": {"category": "plastic", "bin_color": "Red", "bin_label": "Plastic waste", "instructions": "Empty and clean suitable plastic containers before disposal."},
    "Vegetation": {"category": "organic", "bin_color": "Green", "bin_label": "Organic waste", "instructions": "Separate leaves and garden waste for composting."},
    "Miscellaneous Trash": {"category": "residual", "bin_color": "Red", "bin_label": "Residual waste", "instructions": "Separate residual waste from recyclable and compostable materials."},
    "Textile Trash": {"category": "textile", "bin_color": "Red", "bin_label": "Textile and residual waste", "instructions": "Reuse or donate wearable textiles. Separate damaged textiles for appropriate disposal."},
}


_session = None
_classes = None


def get_model():
    global _session, _classes

    if _session is None:
        if not MODEL_PATH.exists() or not CLASSES_PATH.exists():
            raise FileNotFoundError("AI waste model files are missing.")

        with open(CLASSES_PATH, encoding="utf-8") as file:
            _classes = json.load(file)

        _session = ort.InferenceSession(
            str(MODEL_PATH),
            providers=["CPUExecutionProvider"]
        )

    return _session, _classes


def preprocess_image(image):
    image = ImageOps.exif_transpose(image).convert("RGB")
    width, height = image.size
    scale = 256 / min(width, height)
    size = (round(width * scale), round(height * scale))
    image = image.resize(size, Image.Resampling.BILINEAR)

    left = (image.width - 224) // 2
    top = (image.height - 224) // 2
    image = image.crop((left, top, left + 224, top + 224))

    array = np.asarray(image, dtype=np.float32) / 255.0
    array = (array - [0.485, 0.456, 0.406]) / [0.229, 0.224, 0.225]
    return np.transpose(array, (2, 0, 1))[None, ...].astype(np.float32)


def classify_waste(uploaded_image):
    session, classes = get_model()
    uploaded_image.seek(0)

    with Image.open(uploaded_image) as image:
        image_array = preprocess_image(image)

    input_name = session.get_inputs()[0].name
    logits = session.run(None, {input_name: image_array})[0][0]

    probabilities = np.exp(logits - np.max(logits))
    probabilities /= probabilities.sum()

    index = int(np.argmax(probabilities))
    confidence = float(probabilities[index])
    label = classes[index]

    if confidence < CONFIDENCE_THRESHOLD:
        return {
            "prediction": {
                "category": None,
                "label": "Uncertain result",
                "confidence": round(confidence * 100, 2),
            },
            "guidance": None,
            "needs_manual_check": True,
        }

    return {
        "prediction": {
            "category": GUIDANCE[label]["category"],
            "label": label,
            "confidence": round(confidence * 100, 2),
        },
        "guidance": {
            "bin_color": GUIDANCE[label]["bin_color"],
            "bin_label": GUIDANCE[label]["bin_label"],
            "instructions": GUIDANCE[label]["instructions"],
        },
        "needs_manual_check": False,
    }