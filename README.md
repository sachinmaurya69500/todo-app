# To-Do List Manager (Flask + MongoDB Atlas + Authentication)

A full-stack to-do list web application with:

- Flask backend (REST-like endpoints)
- MongoDB Atlas database via Flask-PyMongo
- HTML/CSS/JavaScript frontend using Fetch API for async CRUD
- Flask-Login authentication and per-user task isolation

## Project Structure

```text
todo-app/
├── app.py
├── requirements.txt
├── .env.example
├── .gitignore
├── templates/
│   ├── login.html
│   ├── register.html
│   └── index.html
└── static/
    ├── style.css
    └── app.js
```

## Features

- Create tasks
- Read/list tasks
- Update task text
- Mark tasks as completed/incomplete
- Delete tasks
- No full-page refresh for create/update/delete/toggle actions
- Due dates and priority levels (low/medium/high)
- Dashboard filters: All, Active, Completed, High Priority
- User registration/login/logout
- Each user can only access their own tasks

## Task Schema

Each task document in MongoDB includes:

- `task_content` (string)
- `completed` (boolean)
- `priority` (string: `low`, `medium`, `high`)
- `due_date` (date, optional)
- `created_at` (timestamp)
- `user_id` (ObjectId reference to users collection)

Each user document includes:

- `username` (string, unique)
- `password_hash` (string, Werkzeug hash)
- `created_at` (timestamp)

## Setup

1. Create and activate a virtual environment.
2. Install dependencies:

	```bash
	pip install -r requirements.txt
	```

3. Set your MongoDB Atlas URI:

	```bash
	cp .env.example .env
	```

	Then edit `.env` and set `MONGO_URI`.

   Also set a secure `SECRET_KEY` for Flask sessions.

4. Run the app:

	```bash
	python app.py
	```

5. Open:

	```text
	http://127.0.0.1:5000
	```

## Routes

- `GET /register` - Registration page
- `POST /register` - Create account
- `GET /login` - Login page
- `POST /login` - Authenticate user
- `POST /logout` - Logout current user
- `GET /` - Authenticated dashboard (shows only current user's tasks)
- `POST /add` - Create task for current user
- `POST /update/<id>` - Update current user's task
- `POST /delete/<id>` - Delete current user's task

## Notes

- If you do not use a `.env` loader library, export `MONGO_URI` before running:

  ```bash
	export SECRET_KEY="a_long_random_secret"
  export MONGO_URI="your_mongodb_atlas_connection_string"
  ```
