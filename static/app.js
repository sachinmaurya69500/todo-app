const addTaskForm = document.getElementById("add-task-form");
const taskInput = document.getElementById("task-input");
const priorityInput = document.getElementById("priority-input");
const dueDateInput = document.getElementById("due-date-input");
const taskList = document.getElementById("task-list");
const statusMessage = document.getElementById("status-message");
const filterButtons = document.querySelectorAll(".filter-btn");
let currentFilter = "all";

function showMessage(message, isError = false) {
    statusMessage.textContent = message;
    statusMessage.style.color = isError ? "#b91c1c" : "#374151";
}

function createTaskElement(task) {
    const li = document.createElement("li");
    li.className = `task-item${task.completed ? " completed" : ""}`;
    li.dataset.id = task._id;
    li.dataset.completed = String(Boolean(task.completed));
    li.dataset.priority = task.priority || "medium";

    li.innerHTML = `
        <input class="task-toggle" type="checkbox" aria-label="Mark task as completed" ${task.completed ? "checked" : ""} />
        <div class="task-main">
            <span class="task-content"></span>
            <input class="task-edit-input hidden" type="text" aria-label="Edit task content" />
            <div class="task-meta">
                <span class="priority-badge"></span>
                <span class="due-date"></span>
            </div>
            <div class="task-edit-meta hidden">
                <select class="task-edit-priority" aria-label="Edit task priority">
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                </select>
                <input class="task-edit-due-date" type="date" aria-label="Edit task due date" />
            </div>
        </div>
        <div class="task-actions">
            <button class="edit-btn" type="button">Edit</button>
            <button class="save-btn hidden" type="button">Save</button>
            <button class="delete-btn" type="button">Delete</button>
        </div>
    `;

    li.querySelector(".task-content").textContent = task.task_content;
    li.querySelector(".task-edit-input").value = task.task_content;
    li.querySelector(".task-edit-priority").value = task.priority || "medium";
    li.querySelector(".task-edit-due-date").value = task.due_date || "";
    syncTaskMeta(li, task);
    return li;
}

function syncTaskMeta(item, task) {
    item.dataset.completed = String(Boolean(task.completed));
    item.dataset.priority = task.priority || "medium";
    item.classList.toggle("completed", Boolean(task.completed));

    const badge = item.querySelector(".priority-badge");
    badge.className = `priority-badge priority-${task.priority || "medium"}`;
    badge.textContent = (task.priority || "medium").toUpperCase();

    const dueDate = item.querySelector(".due-date");
    dueDate.textContent = `Due: ${task.due_date || "No date"}`;
}

function applyFilter() {
    const taskItems = taskList.querySelectorAll(".task-item");
    taskItems.forEach((item) => {
        const isCompleted = item.dataset.completed === "true";
        const priority = item.dataset.priority || "medium";

        const visible =
            currentFilter === "all" ||
            (currentFilter === "active" && !isCompleted) ||
            (currentFilter === "completed" && isCompleted) ||
            (currentFilter === "high" && priority === "high");

        item.classList.toggle("is-filtered-out", !visible);
    });
}

function clearEmptyStateIfPresent() {
    const empty = taskList.querySelector(".empty-state");
    if (empty) {
        empty.remove();
    }
}

async function postJson(url, body = {}) {
    const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
    });

    const data = await response.json();
    if (!response.ok) {
        throw new Error(data.error || "Request failed.");
    }
    return data;
}

taskList.addEventListener("click", async (event) => {
    const item = event.target.closest(".task-item");
    if (!item) {
        return;
    }

    const taskId = item.dataset.id;
    const contentSpan = item.querySelector(".task-content");
    const editInput = item.querySelector(".task-edit-input");
    const editPriority = item.querySelector(".task-edit-priority");
    const editDueDate = item.querySelector(".task-edit-due-date");
    const editMeta = item.querySelector(".task-edit-meta");
    const taskMeta = item.querySelector(".task-meta");
    const editBtn = item.querySelector(".edit-btn");
    const saveBtn = item.querySelector(".save-btn");

    if (event.target.classList.contains("delete-btn")) {
        try {
            await postJson(`/delete/${taskId}`);
            item.remove();

            if (!taskList.querySelector(".task-item")) {
                const empty = document.createElement("li");
                empty.className = "empty-state";
                empty.textContent = "No tasks yet. Add one above.";
                taskList.appendChild(empty);
            }

            applyFilter();
            showMessage("Task deleted.");
        } catch (error) {
            showMessage(error.message, true);
        }
    }

    if (event.target.classList.contains("edit-btn")) {
        contentSpan.classList.add("hidden");
        editInput.classList.remove("hidden");
        taskMeta.classList.add("hidden");
        editMeta.classList.remove("hidden");
        editBtn.classList.add("hidden");
        saveBtn.classList.remove("hidden");
        editInput.focus();
    }

    if (event.target.classList.contains("save-btn")) {
        const updatedContent = editInput.value.trim();
        if (!updatedContent) {
            showMessage("Task content cannot be empty.", true);
            return;
        }

        try {
            const result = await postJson(`/update/${taskId}`, {
                task_content: updatedContent,
                priority: editPriority.value,
                due_date: editDueDate.value,
            });
            contentSpan.textContent = result.task.task_content;
            editInput.value = result.task.task_content;
            editPriority.value = result.task.priority || "medium";
            editDueDate.value = result.task.due_date || "";
            contentSpan.classList.remove("hidden");
            editInput.classList.add("hidden");
            taskMeta.classList.remove("hidden");
            editMeta.classList.add("hidden");
            editBtn.classList.remove("hidden");
            saveBtn.classList.add("hidden");
            syncTaskMeta(item, result.task);
            applyFilter();
            showMessage("Task updated.");
        } catch (error) {
            showMessage(error.message, true);
        }
    }
});

taskList.addEventListener("change", async (event) => {
    if (!event.target.classList.contains("task-toggle")) {
        return;
    }

    const item = event.target.closest(".task-item");
    const taskId = item.dataset.id;
    const completed = event.target.checked;

    try {
        const result = await postJson(`/update/${taskId}`, { completed });
        syncTaskMeta(item, result.task);
        applyFilter();
        showMessage(result.task.completed ? "Task marked as completed." : "Task marked as pending.");
    } catch (error) {
        event.target.checked = !completed;
        showMessage(error.message, true);
    }
});

filterButtons.forEach((button) => {
    button.addEventListener("click", () => {
        currentFilter = button.dataset.filter;
        filterButtons.forEach((btn) => btn.classList.remove("active"));
        button.classList.add("active");
        applyFilter();
    });
});

addTaskForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const taskContent = taskInput.value.trim();

    if (!taskContent) {
        showMessage("Task content is required.", true);
        return;
    }

    try {
        const result = await postJson("/add", {
            task_content: taskContent,
            priority: priorityInput.value,
            due_date: dueDateInput.value,
        });
        clearEmptyStateIfPresent();
        const taskEl = createTaskElement(result.task);
        taskList.prepend(taskEl);
        taskInput.value = "";
        priorityInput.value = "medium";
        dueDateInput.value = "";
        applyFilter();
        showMessage("Task added.");
    } catch (error) {
        showMessage(error.message, true);
    }
});

applyFilter();
