import os
from datetime import datetime, timezone

from bson import ObjectId
from flask import Flask, jsonify, redirect, render_template, request, url_for
from flask_login import LoginManager, UserMixin, current_user, login_required, login_user, logout_user
from flask_pymongo import PyMongo
from werkzeug.security import check_password_hash, generate_password_hash


app = Flask(__name__)
app.config["SECRET_KEY"] = os.getenv("SECRET_KEY", "dev-secret-key-change-me")
app.config["MONGO_URI"] = os.getenv(
    "MONGO_URI",
    "mongodb+srv://<username>:<password>@<cluster-url>/<db-name>?retryWrites=true&w=majority&appName=todo-app",
)
mongo = PyMongo(app)
mongo.db.users.create_index("username", unique=True)

login_manager = LoginManager()
login_manager.login_view = "login"
login_manager.init_app(app)


class User(UserMixin):
    def __init__(self, user_doc: dict):
        self.id = str(user_doc["_id"])
        self.username = user_doc["username"]


@login_manager.user_loader
def load_user(user_id: str):
    try:
        user_doc = mongo.db.users.find_one({"_id": ObjectId(user_id)})
    except Exception:
        return None

    if not user_doc:
        return None
    return User(user_doc)


def _parse_due_date(value):
    if value is None or str(value).strip() == "":
        return None
    try:
        return datetime.fromisoformat(str(value)).date()
    except ValueError:
        return None


def _serialize_task(task: dict) -> dict:
    return {
        "_id": str(task["_id"]),
        "task_content": task["task_content"],
        "completed": bool(task.get("completed", False)),
        "priority": task.get("priority", "medium"),
        "due_date": task.get("due_date").isoformat() if task.get("due_date") else None,
        "created_at": task.get("created_at").isoformat() if task.get("created_at") else None,
    }


@app.get("/")
@login_required
def index():
    tasks_cursor = mongo.db.tasks.find({"user_id": ObjectId(current_user.get_id())}).sort("created_at", -1)
    tasks = [_serialize_task(task) for task in tasks_cursor]
    return render_template("index.html", tasks=tasks)


@app.route("/register", methods=["GET", "POST"])
def register():
    if current_user.is_authenticated:
        return redirect(url_for("index"))

    if request.method == "GET":
        return render_template("register.html")

    username = (request.form.get("username") or "").strip().lower()
    password = request.form.get("password") or ""

    if not username or not password:
        return render_template("register.html", error="Username and password are required.")

    existing = mongo.db.users.find_one({"username": username})
    if existing:
        return render_template("register.html", error="Username is already taken.")

    user_doc = {
        "username": username,
        "password_hash": generate_password_hash(password),
        "created_at": datetime.now(timezone.utc),
    }
    inserted = mongo.db.users.insert_one(user_doc)
    user_doc["_id"] = inserted.inserted_id
    login_user(User(user_doc))
    return redirect(url_for("index"))


@app.route("/login", methods=["GET", "POST"])
def login():
    if current_user.is_authenticated:
        return redirect(url_for("index"))

    if request.method == "GET":
        return render_template("login.html")

    username = (request.form.get("username") or "").strip().lower()
    password = request.form.get("password") or ""

    user_doc = mongo.db.users.find_one({"username": username})
    if not user_doc or not check_password_hash(user_doc.get("password_hash", ""), password):
        return render_template("login.html", error="Invalid username or password.")

    login_user(User(user_doc))
    return redirect(url_for("index"))


@app.post("/logout")
@login_required
def logout():
    logout_user()
    return redirect(url_for("login"))


@app.post("/add")
@login_required
def add_task():
    payload = request.get_json(silent=True) or {}
    task_content = (payload.get("task_content") or "").strip()
    priority = str(payload.get("priority", "medium")).strip().lower()
    due_date = _parse_due_date(payload.get("due_date"))

    if payload.get("due_date") not in (None, "") and due_date is None:
        return jsonify({"error": "Invalid due date format."}), 400

    if priority not in {"low", "medium", "high"}:
        return jsonify({"error": "Priority must be low, medium, or high."}), 400

    if not task_content:
        return jsonify({"error": "Task content is required."}), 400

    task_doc = {
        "user_id": ObjectId(current_user.get_id()),
        "task_content": task_content,
        "completed": False,
        "priority": priority,
        "due_date": due_date,
        "created_at": datetime.now(timezone.utc),
    }
    inserted = mongo.db.tasks.insert_one(task_doc)
    task_doc["_id"] = inserted.inserted_id

    return jsonify({"message": "Task added.", "task": _serialize_task(task_doc)}), 201


@app.post("/update/<task_id>")
@login_required
def update_task(task_id: str):
    payload = request.get_json(silent=True) or {}
    update_fields = {}

    if "task_content" in payload:
        content = str(payload.get("task_content", "")).strip()
        if not content:
            return jsonify({"error": "Task content cannot be empty."}), 400
        update_fields["task_content"] = content

    if "completed" in payload:
        update_fields["completed"] = bool(payload.get("completed"))

    if "priority" in payload:
        priority = str(payload.get("priority", "")).strip().lower()
        if priority not in {"low", "medium", "high"}:
            return jsonify({"error": "Priority must be low, medium, or high."}), 400
        update_fields["priority"] = priority

    if "due_date" in payload:
        if payload.get("due_date") in (None, ""):
            update_fields["due_date"] = None
        else:
            due_date = _parse_due_date(payload.get("due_date"))
            if due_date is None:
                return jsonify({"error": "Invalid due date format."}), 400
            update_fields["due_date"] = due_date

    if not update_fields:
        return jsonify({"error": "No valid fields to update."}), 400

    try:
        object_id = ObjectId(task_id)
    except Exception:
        return jsonify({"error": "Invalid task id."}), 400

    result = mongo.db.tasks.update_one(
        {"_id": object_id, "user_id": ObjectId(current_user.get_id())}, {"$set": update_fields}
    )
    if result.matched_count == 0:
        return jsonify({"error": "Task not found."}), 404

    updated = mongo.db.tasks.find_one({"_id": object_id, "user_id": ObjectId(current_user.get_id())})
    return jsonify({"message": "Task updated.", "task": _serialize_task(updated)}), 200


@app.post("/delete/<task_id>")
@login_required
def delete_task(task_id: str):
    try:
        object_id = ObjectId(task_id)
    except Exception:
        return jsonify({"error": "Invalid task id."}), 400

    result = mongo.db.tasks.delete_one({"_id": object_id, "user_id": ObjectId(current_user.get_id())})
    if result.deleted_count == 0:
        return jsonify({"error": "Task not found."}), 404

    return jsonify({"message": "Task deleted."}), 200


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5000, debug=True)
