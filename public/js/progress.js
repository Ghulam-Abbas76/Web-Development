const boxes = document.querySelectorAll('input[type="checkbox"][data-task-id]');
const pct = document.getElementById('progressPct');
const readiness = document.getElementById('readiness');
const bar = document.querySelector('.progressbar span');

boxes.forEach((box) => {
  box.addEventListener('change', async () => {
    const taskId = box.dataset.taskId;
    const res = await fetch(`/app/tasks/${taskId}/toggle`, { method: 'POST' });
    if (!res.ok) return;
    const data = await res.json();
    pct.textContent = `${data.percentage}%`;
    readiness.textContent = `${data.readiness}/100`;
    bar.style.width = `${data.percentage}%`;
  });
});
