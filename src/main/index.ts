import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { app, dialog, Menu, type BrowserWindow } from 'electron'
import { log } from './logger'
import * as repo from './db/repositories'
import * as calendarRepo from './db/calendar'
import { syncCalendarById } from './services/ical'
import { buildReportHtml } from './services/report'
import {
  backupToGitHub,
  getGitHubConfigView,
  restoreFromGitHub,
  runAutoBackupIfDue,
  saveGitHubConfig,
  startGitHubAutoBackup,
  stopGitHubAutoBackup,
} from './services/github'
import { timerService } from './services/timer'
import { pomodoroService } from './services/pomodoro'
import { onPomodoroChanged, onTimerChanged } from './events'
import { setAppInfo } from './runtime'
import { registerIpc, broadcastPomodoro, broadcastTimer } from './ipc'
import { createMainWindow, setAllowClose, showMainWindow } from './window'
import { createTray, destroyTray, refreshTray, tickTray } from './tray'
import { registerShortcuts, unregisterShortcuts } from './shortcuts'
import { prepareVault } from './vault/config'
import * as sectionsRepo from './vault/sections'
import { registerCoverProtocol } from './vault/covers'

const smoke = process.env.TIMETRACK_SMOKE === "1";
const uiSmoke = process.env.TIMETRACK_UI_SMOKE === "1";
app.setName("TimeTrack");
if (process.platform === "win32") app.setAppUserModelId("com.mangostep.desktop");
if (smoke || uiSmoke) {
	process.env.TIMETRACK_PLAIN_SECRETS = "1";
	const smokeDir = path.join(app.getPath("temp"), `timetrack-smoke-${process.pid}-${Date.now()}`);
	app.setPath("userData", smokeDir);
}
var runSmoke = async (vaultPath: string) => {
	try {
		const task = await repo.createTask({
			title: "Smoke task",
			projectId: (await repo.createProject({
				name: "Smoke project",
				color: "#5B7CFF"
			})).id,
			estimateMinutes: 30,
			noteMd: "# Smoke note\n\n- [ ] привет **мир**",
			tagIds: []
		});
		const tag = await repo.createTag("smoke");
		if ((await repo.updateTask({
			id: task.id,
			tagIds: [tag.id],
			status: "in_progress"
		})).note_md !== "# Smoke note\n\n- [ ] привет **мир**") throw new Error("note_md was not persisted");
		const reloaded = await repo.updateTask({
			id: task.id,
			noteMd: "## Обновлено\n\n| a | b |\n| - | - |"
		});
		if (!reloaded.note_md?.startsWith("## Обновлено")) throw new Error("note_md was not updated");
		if (!(await repo.updateTask({
			id: task.id,
			status: "in_progress"
		})).note_md?.startsWith("## Обновлено")) throw new Error("note_md was cleared by a partial update");
		await timerService.start(task.id);
		await new Promise((resolve) => setTimeout(resolve, 1200));
		await timerService.pause();
		await new Promise((resolve) => setTimeout(resolve, 300));
		await timerService.resume();
		await new Promise((resolve) => setTimeout(resolve, 800));
		const entry = await timerService.stop();
		if (!entry || entry.duration_seconds < 1) throw new Error("Timer did not produce a time entry");
		const now = Date.now();
		const manual = await repo.createEntry({
			taskId: task.id,
			description: "Manual smoke entry",
			startedAt: (/* @__PURE__ */ new Date(now - 36e5)).toISOString(),
			endedAt: (/* @__PURE__ */ new Date(now - 18e5)).toISOString()
		});
		const entries = await repo.listEntries((/* @__PURE__ */ new Date(now - 864e5)).toISOString(), new Date(now + 864e5).toISOString());
		const summary = await repo.getSummary();
		const daily = await repo.getDaily(14);
		const byProject = await repo.getByProject(30);
		const state = await repo.getTimerState();
		const streak = await repo.getStreak();
		if (streak < 1) throw new Error("getStreak did not detect today");
		const trackedTask = await repo.getTask(task.id);
		if (trackedTask.tracked_seconds < 1800) throw new Error("Task tracked_seconds was not aggregated");
		await repo.setSetting("daily_goal_minutes", 300);
		const goalView = await repo.getSettingsView();
		if (goalView.dailyGoalMinutes !== 300) throw new Error("Daily goal setting was not saved");
		await repo.setSetting("theme", "dark");
		if ((await repo.getSettingsView()).theme !== "dark") throw new Error("Theme setting was not saved");
		await repo.setSetting("theme", "light");
		if (entries.length < 2 || manual.duration_seconds !== 1800 || state.task_id !== null) throw new Error("Database assertions failed");
		const doomed = await repo.createProject({
			name: "Smoke doomed",
			color: "#F45B69"
		});
		const orphan = await repo.createTask({
			title: "Orphan task",
			projectId: doomed.id,
			estimateMinutes: 5,
			tagIds: []
		});
		const projectsBeforeDelete = await repo.listProjects();
		await repo.deleteProject(doomed.id);
		const projectsAfterDelete = await repo.listProjects();
		if (projectsAfterDelete.some((item) => item.id === doomed.id)) throw new Error("deleteProject did not remove the project");
		if (projectsAfterDelete.length !== projectsBeforeDelete.length - 1) throw new Error("deleteProject did not remove exactly one project");
		const orphanReloaded = await repo.getTask(orphan.id);
		if (!orphanReloaded || orphanReloaded.project_id !== null) throw new Error("deleteProject did not detach the task");
		if (orphanReloaded.project_name !== null) throw new Error("listTasks still resolves a name for the deleted project");
		if ((await calendarRepo.listCalendars()).length === 0) throw new Error("No default calendar was seeded");
		const localEvent = await calendarRepo.createEvent({
			calendarId: (await calendarRepo.createCalendar({
				name: "Smoke local",
				kind: "local",
				color: "#3DD68C"
			})).id,
			title: "Smoke event",
			startsAt: new Date(Date.now() + 36e5).toISOString(),
			endsAt: new Date(Date.now() + 72e5).toISOString()
		});
		const eventFrom = (/* @__PURE__ */ new Date(Date.now() - 864e5)).toISOString();
		const eventTo = new Date(Date.now() + 2592e6).toISOString();
		if (!(await calendarRepo.listEvents(eventFrom, eventTo)).some((item) => item.id === localEvent.id)) throw new Error("Local calendar event was not listed");
		if ((await calendarRepo.updateEvent({
			id: localEvent.id,
			title: "Smoke event updated"
		})).title !== "Smoke event updated") throw new Error("Calendar event was not updated");
		if (!(await calendarRepo.listUpcomingEvents((/* @__PURE__ */ new Date()).toISOString(), 5)).some((item) => item.id === localEvent.id)) throw new Error("Upcoming events did not include the created event");
		const icsStart = new Date(Date.now() + 864e5);
		icsStart.setUTCHours(10, 0, 0, 0);
		const icsStartStamp = icsStart.toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
		const ics = [
			"BEGIN:VCALENDAR",
			"VERSION:2.0",
			"PRODID:-//MangoStep//Smoke//EN",
			"BEGIN:VEVENT",
			"UID:smoke-recurring@mangostep",
			`DTSTAMP:${icsStartStamp}`,
			`DTSTART:${icsStartStamp}`,
			`DTEND:${icsStartStamp}`,
			"RRULE:FREQ=DAILY;COUNT=4",
			"SUMMARY:Smoke recurring",
			"END:VEVENT",
			"BEGIN:VEVENT",
			"UID:smoke-single@mangostep",
			`DTSTAMP:${icsStartStamp}`,
			`DTSTART:${icsStartStamp}`,
			`DTEND:${icsStartStamp}`,
			"SUMMARY:Smoke single",
			"END:VEVENT",
			"END:VCALENDAR"
		].join("\r\n");
		const server = http.createServer((_request, response) => {
			response.writeHead(200, { "content-type": "text/calendar; charset=utf-8" });
			response.end(ics);
		});
		await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
		const address = server.address();
		const icalCalendar = await calendarRepo.createCalendar({
			name: "Smoke iCal",
			kind: "ical",
			color: "#F5A524",
			icalUrl: `http://127.0.0.1:${typeof address === "object" && address ? address.port : 0}/calendar.ics`
		});
		try {
			const firstSync = await syncCalendarById(icalCalendar.id);
			const icalItems = (await calendarRepo.listEvents(eventFrom, eventTo)).filter((item) => item.calendar_id === icalCalendar.id);
			if (firstSync.imported < 5 || icalItems.length < 5) throw new Error(`iCal sync imported ${firstSync.imported} (expected >= 5)`);
			if (icalItems.filter((item) => item.title === "Smoke recurring").length !== 4) throw new Error("Recurring iCal event was not expanded to 4 instances");
			const secondSync = await syncCalendarById(icalCalendar.id);
			const afterSecond = (await calendarRepo.listEvents(eventFrom, eventTo)).filter((item) => item.calendar_id === icalCalendar.id);
			if (secondSync.removed !== 0 || afterSecond.length !== icalItems.length) throw new Error("iCal resync was not idempotent");
			if (!(await calendarRepo.getCalendar(icalCalendar.id)).last_synced_at) throw new Error("iCal calendar was not marked as synced");
		} finally {
			server.close();
		}
		const smokeNote = await repo.createNote({
			title: "Smoke note",
			bodyMd: "# Заметка\n\n- [x] пункт"
		});
		const noteList = await repo.listNotes();
		const updatedNote = await repo.updateNote({
			id: smokeNote.id,
			bodyMd: "обновлено",
			pinned: true
		});
		if (!noteList.some((item) => item.id === smokeNote.id) || updatedNote.body_md !== "обновлено" || updatedNote.pinned !== true) throw new Error("Notes CRUD failed");
		await repo.deleteNote(smokeNote.id);
		const seededSections = await sectionsRepo.listSections();
		if (!seededSections.some((item) => item.name === "Книги")) throw new Error("Default section was not seeded");
		const smokeSection = await sectionsRepo.createSection({
			name: "Smoke section",
			description: "Sections smoke",
			icon: "film",
			statusOptions: ["Новое", "Готово"],
			statusColors: { "Новое": "#5B7CFF", "Готово": "#3DD68C" },
			fields: [{ label: "Автор", type: "text" }]
		});
		if (smokeSection.status_colors["Готово"] !== "#3DD68C") throw new Error("Section status colors were not persisted");
		const fallbackSection = await sectionsRepo.createSection({
			name: "Smoke fallback",
			statusOptions: ["Хочу прочитать", "Читаю", "Прочитано"]
		});
		if (fallbackSection.status_colors["Хочу прочитать"] !== "#5B7CFF" || fallbackSection.status_colors["Читаю"] !== "#F5A524" || fallbackSection.status_colors["Прочитано"] !== "#3DD68C") throw new Error("Default status colors were not semantic");
		await sectionsRepo.removeSection(fallbackSection.id);
		const smokeSectionItem = await sectionsRepo.createSectionItem({
			sectionId: smokeSection.id,
			title: "Smoke item",
			coverUrl: "https://example.com/cover.jpg",
			status: "Готово",
			rating: 5,
			verdictMd: "# Вердикт",
			tags: ["smoke", "tag"],
			favorite: true,
			values: { [smokeSection.fields[0].id]: "Smoke author" }
		});
		if (smokeSectionItem.tags.join(",") !== "smoke,tag" || !smokeSectionItem.favorite) throw new Error("Section item tags or favorite were not persisted");
		const listedSections = await sectionsRepo.listSections();
		if (!listedSections.some((item) => item.id === smokeSection.id && item.item_count === 1)) throw new Error("Section item count was not updated");
		const listedSectionItems = await sectionsRepo.listSectionItems(smokeSection.id);
		if (!listedSectionItems.some((item) => item.id === smokeSectionItem.id && item.values[smokeSection.fields[0].id] === "Smoke author" && item.tags.includes("smoke") && item.favorite)) throw new Error("Section item was not persisted");
		await sectionsRepo.updateSectionItem({ id: smokeSectionItem.id, title: "Smoke item updated", rating: 4, tags: ["updated"], favorite: false, status: null });
		const updatedSectionItem = (await sectionsRepo.listSectionItems(smokeSection.id)).find((item) => item.id === smokeSectionItem.id);
		if (!updatedSectionItem || updatedSectionItem.title !== "Smoke item updated" || updatedSectionItem.rating !== 4 || updatedSectionItem.tags.join(",") !== "updated" || updatedSectionItem.favorite || updatedSectionItem.status !== null) throw new Error("Section item was not updated");
		await sectionsRepo.removeSection(smokeSection.id);
		if ((await sectionsRepo.listSections()).some((item) => item.id === smokeSection.id)) throw new Error("Section was not removed");
		const reportHtml = await buildReportHtml({
			from: (/* @__PURE__ */ new Date(Date.now() - 6048e5)).toISOString(),
			to: (/* @__PURE__ */ new Date()).toISOString()
		});
		if (!reportHtml.includes("Сводка за период") || !reportHtml.includes("Проекты")) throw new Error("Report HTML generation failed");
		try {
			saveGitHubConfig({
				repository: "smoke/repo",
				branch: "main",
				path: "MangoStep",
				token: "ghp_Ф",
				autoBackupEnabled: false
			});
			throw new Error("Invalid GitHub token was accepted");
		} catch (error) {
			if (!(error instanceof Error) || !error.message.includes("недопустимые символы")) throw error;
		}
		const githubSaved = saveGitHubConfig({
			repository: "smoke/repo",
			branch: "main",
			path: "MangoStep",
			token: "Bearer smoke-token",
			autoBackupEnabled: false
		});
		if (!githubSaved.hasToken || githubSaved.repository !== "smoke/repo") throw new Error("GitHub backup config was not saved");
		let githubRestore = false;
		let githubAuto = false;
		if (process.env.MANGOSTEP_GITHUB_API_URL) {
			saveGitHubConfig({
				repository: "owner/repo",
				branch: "main",
				path: "MangoStep",
				token: "smoke-token",
				autoBackupEnabled: false
			});
			const obsidianDir = path.join(vaultPath, "Заметки", ".obsidian", "plugins", "smoke");
			fs.mkdirSync(obsidianDir, { recursive: true });
			fs.writeFileSync(path.join(obsidianDir, "main.js"), Buffer.alloc(11 * 1024 * 1024, 120));
			const githubBackup = await backupToGitHub(vaultPath);
			if (githubBackup.files < 1) throw new Error("GitHub backup did not save files");
			const tagsPath = path.join(vaultPath, "Tags.md");
			const originalTags = fs.readFileSync(tagsPath, "utf8");
			const extraPath = path.join(vaultPath, "smoke-restore-extra.md");
			fs.writeFileSync(extraPath, "# extra\n", "utf8");
			fs.writeFileSync(tagsPath, `${originalTags}\nrestored?\n`, "utf8");
			const githubRestored = await restoreFromGitHub(vaultPath);
			if (fs.existsSync(extraPath)) throw new Error("GitHub restore did not remove an extra file");
			if (fs.readFileSync(tagsPath, "utf8") !== originalTags) throw new Error("GitHub restore did not restore file content");
			if (!fs.existsSync(githubRestored.restorePointPath)) throw new Error("GitHub restore point was not created");
			if (!fs.existsSync(path.join(obsidianDir, "main.js"))) throw new Error("GitHub restore removed .obsidian");
			githubRestore = true;
			saveGitHubConfig({
				repository: "owner/repo",
				branch: "main",
				path: "MangoStepAuto",
				token: "smoke-token",
				autoBackupEnabled: true,
				autoBackupIntervalMinutes: 5
			});
			const autoBefore = getGitHubConfigView();
			await runAutoBackupIfDue(vaultPath);
			const autoAfter = getGitHubConfigView();
			if (!autoAfter.lastAutoBackupAt || autoAfter.lastAutoBackupAt === autoBefore.lastAutoBackupAt) throw new Error("GitHub auto backup did not run");
			if (!autoAfter.lastAutoBackupCheckAt) throw new Error("GitHub auto backup did not record a check");
			await runAutoBackupIfDue(vaultPath);
			if (getGitHubConfigView().lastAutoBackupAt !== autoAfter.lastAutoBackupAt) throw new Error("GitHub auto backup did not skip an unchanged vault");
			githubAuto = true;
		}
		const githubCleared = saveGitHubConfig({
			repository: "smoke/repo",
			branch: "main",
			path: "MangoStep",
			clearToken: true
		});
		if (githubCleared.hasToken) throw new Error("GitHub backup token was not cleared");
		if (getGitHubConfigView().repository !== "smoke/repo") throw new Error("GitHub backup config was not loaded");
		console.log(`SMOKE_OK ${JSON.stringify({
			version: app.getVersion(),
			taskId: task.id,
			timerEntrySeconds: entry.duration_seconds,
			manualEntrySeconds: manual.duration_seconds,
			entries: entries.length,
			summary,
			dailyDays: daily.length,
			projects: byProject.length,
			timerIdle: state.task_id === null,
			noteMd: reloaded.note_md?.slice(0, 20),
			projectDelete: true,
			calendar: true,
			ical: true,
			streak,
			dailyGoal: goalView.dailyGoalMinutes,
			theme: true,
			notes: true,
			report: true,
			github: true,
			githubRestore,
			sections: true,
			githubAuto,
			upcoming: true,
			taskTracked: trackedTask.tracked_seconds
		})}`);
		const userData = app.getPath("userData");
		try {
			fs.rmSync(userData, {
				recursive: true,
				force: true
			});
		} catch {}
		app.exit(0);
	} catch (error) {
		console.error("SMOKE_FAIL", error);
		app.exit(1);
	}
};
var runUiSmoke = async (window: BrowserWindow, vaultPath: string) => {
	try {
		const coversDir = path.join(vaultPath, "Sections", ".covers");
		fs.mkdirSync(coversDir, { recursive: true });
		fs.writeFileSync(path.join(coversDir, "ui-smoke.png"), Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2nXQAAAAASUVORK5CYII=", "base64"));
		const deadline = new Date();
		deadline.setHours(12, 0, 0, 0);
		await repo.createTask({
			title: "UI smoke deadline",
			dueAt: deadline.toISOString(),
			tagIds: []
		});
		await new Promise<void>((resolve, reject) => {
			const timer = setTimeout(() => reject(/* @__PURE__ */ new Error("Renderer did not finish loading")), 2e4);
			window.webContents.once("did-finish-load", () => {
				clearTimeout(timer);
				resolve();
			});
			window.webContents.once("did-fail-load", (_event: unknown, code: number, description: string) => {
				clearTimeout(timer);
				reject(/* @__PURE__ */ new Error(`Renderer failed to load (${code}): ${description}`));
			});
		});
		await new Promise((resolve) => setTimeout(resolve, 1500));
		window.show();
		window.focus();
		await new Promise((resolve) => setTimeout(resolve, 300));
		const result = await window.webContents.executeJavaScript(`
      (async () => {
        const waitUntil = async (probe, timeout) => {
          const startedAt = Date.now()
          for (;;) {
            const value = await probe()
            if (value) return value
            if (Date.now() - startedAt > (timeout || 6000)) return null
            await new Promise((resolve) => setTimeout(resolve, 100))
          }
        }
        const rafWorks = await new Promise((resolve) => {
          let fired = false
          requestAnimationFrame(() => { fired = true })
          setTimeout(() => resolve(fired), 1200)
        })
        const visibility = document.visibilityState

        const info = await window.timetrack.app.getInfo()
        const task = await window.timetrack.tasks.create({
          title: 'UI smoke focus',
          noteMd: '# Заметка\\n\\n- [x] markdown через IPC'
        })
        await window.timetrack.tasks.update({
          id: task.id,
          noteMd: '# Готово\\n\\n- [x] через IPC\\n\\n**ok**'
        })
        const noted = await window.timetrack.tasks.list({ status: 'all' })
        const notedTask = noted.find((item) => item.id === task.id)
        const started = await window.timetrack.pomodoro.start({
          taskId: task.id,
          config: { workMinutes: 1, breakMinutes: 1, longBreakMinutes: 1, cyclesBeforeLongBreak: 2 }
        })
        const focus = await window.timetrack.pomodoro.get()
        await window.timetrack.pomodoro.stop()
        await window.timetrack.timer.stop()

        const smokeNote = await window.timetrack.notes.create({
          title: 'UI note',
          bodyMd: '# UI заметка'
        })
        const noteList = await window.timetrack.notes.list()
        const updatedSmokeNote = await window.timetrack.notes.update({
          id: smokeNote.id,
          bodyMd: '# UI заметка\\n\\nобновлено',
          pinned: true
        })
        await window.timetrack.notes.remove(smokeNote.id)
        const notesAfter = await window.timetrack.notes.list()
        const notesCrud =
          noteList.some((item) => item.id === smokeNote.id) &&
          updatedSmokeNote.pinned === true &&
          updatedSmokeNote.body_md.includes('обновлено') &&
          !notesAfter.some((item) => item.id === smokeNote.id)

        const nav = await waitUntil(() =>
          [...document.querySelectorAll('button')].find(
            (button) => button.textContent.trim().startsWith('Задачи')
          )
        )
        const navFound = Boolean(nav)
        if (nav) nav.click()

        const noteButton = await waitUntil(() => {
          const row = [...document.querySelectorAll('tr')].find((element) =>
            element.textContent.includes('UI smoke focus')
          )
          return row?.querySelector('[aria-label="Заметки"]') ?? null
        })
        const noteBtnFound = Boolean(noteButton)
        if (noteButton) noteButton.click()

        const editor = await waitUntil(() => {
          const element = document.querySelector('textarea')
          return element && element.value.startsWith('# Готово') ? element : null
        })
        const markdown = await waitUntil(() => document.querySelector('.markdown-body'))
        const dialogMounted = Boolean(markdown || editor)
        const noteRendered = Boolean(
          markdown &&
            markdown.querySelector('h1') &&
            markdown.textContent.includes('Готово') &&
            markdown.querySelector('input[type="checkbox"]') !== null &&
            editor
        )
        const dialogText = document.body.innerText.includes('Markdown · GFM')

        const setter = Object.getOwnPropertyDescriptor(
          window.HTMLTextAreaElement.prototype,
          'value'
        ).set
        const typeInto = (value) => {
          const element = document.querySelector('textarea')
          if (!element || !setter) return false
          setter.call(element, value)
          element.dispatchEvent(new Event('input', { bubbles: true }))
          return true
        }

        typeInto('# Через автосохранение')
        const autoSaved = Boolean(
          await waitUntil(async () => {
            const items = await window.timetrack.tasks.list({ status: 'all' })
            return items.find(
              (item) => item.id === task.id && item.note_md === '# Через автосохранение'
            )
          }, 6000)
        )

        const savedShown = Boolean(
          await waitUntil(
            () => (document.body.innerText.includes('Сохранено') ? true : null),
            4000
          )
        )
        typeInto('# Сохранено при закрытии')
        const dirtyShown = Boolean(
          await waitUntil(
            () => (document.body.innerText.includes('Есть изменения') ? true : null),
            3000
          )
        )
        const doneButton = await waitUntil(() => {
          const dialog = document.querySelector('[role="dialog"]')
          if (!dialog) return null
          return [...dialog.querySelectorAll('button')].find(
            (button) => button.textContent.trim() === 'Готово'
          )
        })
        if (doneButton) doneButton.click()
        const closeSaved = Boolean(
          await waitUntil(async () => {
            const items = await window.timetrack.tasks.list({ status: 'all' })
            return items.find(
              (item) => item.id === task.id && item.note_md === '# Сохранено при закрытии'
            )
          }, 6000)
        )
        const dialogClosed = Boolean(
          await waitUntil(
            () => (document.querySelector('.markdown-body') === null ? true : null),
            6000
          )
        )

        const root = document.getElementById('root')

        const setInput = (element, value) => {
          const descriptor = Object.getOwnPropertyDescriptor(
            window.HTMLInputElement.prototype,
            'value'
          )
          if (!element || !descriptor || !descriptor.set) return false
          descriptor.set.call(element, value)
          element.dispatchEvent(new Event('input', { bubbles: true }))
          return true
        }

        const smokeImageBytes = Uint8Array.from(
          atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2nXQAAAAASUVORK5CYII='),
          (character) => character.charCodeAt(0)
        )

        const projectsButton = await waitUntil(() =>
          [...document.querySelectorAll('button')].find(
            (button) => button.textContent.trim().startsWith('Проекты')
          )
        )
        const projectsBtnFound = Boolean(projectsButton)
        if (projectsButton) projectsButton.click()

        const projectsPageFound = Boolean(
          await waitUntil(() =>
            [...document.querySelectorAll('button')].find(
              (button) => button.textContent.trim() === 'Новый проект'
            ),
            6000
          )
        )
        const newProjectButton = [...document.querySelectorAll('button')].find(
          (button) => button.textContent.trim() === 'Новый проект'
        )
        if (newProjectButton) newProjectButton.click()

        const projectsDialog = await waitUntil(() =>
          [...document.querySelectorAll('[role="dialog"]')].find((element) =>
            element.innerText.includes('Новый проект')
          )
        )
        const projectsDialogFound = Boolean(projectsDialog)

        let projectCreated = false
        let projectDeleted = false
        if (projectsDialog) {
          const nameField = projectsDialog.querySelector('input[placeholder*="Клиентские"]')
          if (nameField && setInput(nameField, 'Удаляемый')) {
            const createButton = [...projectsDialog.querySelectorAll('button')].find(
              (button) => button.textContent.includes('Создать')
            )
            if (createButton) createButton.click()
          }
          projectCreated = Boolean(
            await waitUntil(
              () => (projectsDialog.innerText.includes('Удаляемый') ? true : null),
              4000
            )
          )
          if (projectCreated) {
            const deleteButton = projectsDialog.querySelector(
              '[aria-label="Удалить проект Удаляемый"]'
            )
            if (deleteButton) deleteButton.click()
            const confirmShown = await waitUntil(() =>
              projectsDialog.innerText.includes('потеряют привязку') ? true : null
            )
            if (confirmShown) {
              const confirmButton = [...projectsDialog.querySelectorAll('button')].find(
                (button) => button.textContent.trim() === 'Удалить'
              )
              if (confirmButton) confirmButton.click()
            }
            projectDeleted = Boolean(
              await waitUntil(
                () => (projectsDialog.innerText.includes('Удаляемый') ? null : true),
                6000
              )
            )
          }
          const closeButton = [...projectsDialog.querySelectorAll('button')].find(
            (button) => button.textContent.trim() === 'Закрыть'
          )
          if (closeButton) closeButton.click()
        }

        const tasksNav = await waitUntil(() =>
          [...document.querySelectorAll('button')].find(
            (button) => button.textContent.trim().startsWith('Задачи')
          )
        )
        if (tasksNav) tasksNav.click()

        const quickTaskField = await waitUntil(() =>
          document.querySelector('input[placeholder^="Новая задача:"]')
        )
        const taskQuickAddFound = Boolean(quickTaskField)
        let taskQuickParsed = false
        let boardShown = false
        if (quickTaskField && setInput(quickTaskField, 'UI smoke quick !2 ~45м')) {
          await new Promise((resolve) => setTimeout(resolve, 120))
          const form = quickTaskField.closest('form')
          if (form) form.requestSubmit()
          const createdTask = await waitUntil(async () => {
            const list = await window.timetrack.tasks.list({ status: 'all' })
            return list.find((item) => item.title === 'UI smoke quick') || null
          }, 6000)
          taskQuickParsed = Boolean(
            createdTask &&
              createdTask.priority === 2 &&
              createdTask.estimate_minutes === 45
          )
        }
        const boardButton = [...document.querySelectorAll('button')].find(
          (button) => button.textContent.trim() === 'Доска'
        )
        if (boardButton) boardButton.click()
        boardShown = Boolean(
          await waitUntil(
            () =>
              document.body.innerText.toLowerCase().includes('к выполнению')
                ? true
                : null,
            6000
          )
        )

        const timerNav = await waitUntil(() =>
          [...document.querySelectorAll('button')].find(
            (button) => button.textContent.trim() === 'Обзор'
          )
        )
        if (timerNav) timerNav.click()
        const quickInput = await waitUntil(() =>
          document.querySelector('input[placeholder="Что делаете сегодня?"]')
        )
        const timerPageFound = Boolean(quickInput)
        const quickStartShown = document.body.innerText
          .toLowerCase()
          .includes('быстрый старт')

        let quickStarted = false
        let quickStopped = false
        if (quickInput) {
          if (setInput(quickInput, 'UI smoke quick start')) {
            quickInput.dispatchEvent(
              new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })
            )
          }
          quickStarted = Boolean(
            await waitUntil(
              () => (document.body.innerText.includes('Пауза') ? true : null),
              6000
            )
          )
          const stopButton = await waitUntil(() =>
            [...document.querySelectorAll('button')].find(
              (button) => button.textContent.trim() === 'Стоп'
            )
          )
          if (stopButton) stopButton.click()
          quickStopped = Boolean(
            await waitUntil(
              () =>
                document.querySelector('input[placeholder="Что делаете сегодня?"]')
                  ? true
                  : null,
              6000
            )
          )
        }

        const goalShown = Boolean(document.querySelector('[aria-label="Дневная цель"]'))

        const calendarNav = await waitUntil(() =>
          [...document.querySelectorAll('button')].find(
            (button) =>
              button.textContent.trim() === 'Календарь' &&
              !button.className.includes('border-dashed')
          )
        )
        const calendarNavFound = Boolean(calendarNav)
        if (calendarNav) calendarNav.click()

        const calendarPage = Boolean(
          await waitUntil(
            () =>
              document.body.innerText
                .toLowerCase()
                .includes('задачи с дедлайном')
                ? true
                : null,
            6000
          )
        )
        const monthViewFound = Boolean(
          await waitUntil(() =>
            [...document.querySelectorAll('button')].find(
              (button) => button.textContent.trim() === 'Месяц'
            )
              ? true
              : null
          )
        )

        const taskDeadlineShown = Boolean(
          await waitUntil(
            () => document.querySelector('[title="UI smoke deadline"]'),
            6000
          )
        )

        let taskDeadlineOpened = false
        if (taskDeadlineShown) {
          const deadlineChip = document.querySelector('[title="UI smoke deadline"]')
          if (deadlineChip) {
            deadlineChip.click()
            taskDeadlineOpened = Boolean(
              await waitUntil(
                () =>
                  [...document.querySelectorAll('[role="dialog"]')].find((element) =>
                    element.innerText.includes('Редактировать задачу')
                  )
                    ? true
                    : null,
                4000
              )
            )
            const cancelTask = [...document.querySelectorAll('[role="dialog"] button')].find(
              (button) => button.textContent.trim() === 'Отмена'
            )
            if (cancelTask) cancelTask.click()
            await waitUntil(
              () => (document.querySelector('[role="dialog"]') === null ? true : null),
              4000
            )
          }
        }

        let eventCreated = false
        let weekShown = false
        let eventDetailFound = false
        let detailClosed = false
        let quickAddParsed = false
        let calendarManagerShown = false

        const newEventButton = [...document.querySelectorAll('button')].find(
          (button) => button.textContent.trim() === 'Событие'
        )
        if (newEventButton) {
          newEventButton.click()
          const titleField = await waitUntil(() =>
            document.querySelector('input[placeholder="Название события"]')
          )
          if (titleField && setInput(titleField, 'UI smoke event')) {
            const createButton = await waitUntil(() =>
              [...document.querySelectorAll('[role="dialog"] button')].find(
                (button) => button.textContent.trim() === 'Создать'
              )
            )
            if (createButton) createButton.click()
          }
          eventCreated = Boolean(
            await waitUntil(() => {
              if (document.querySelector('[role="dialog"]')) return null
              return document.body.innerText.includes('UI smoke event') ? true : null
            }, 6000)
          )
        }

        const weekButton = [...document.querySelectorAll('button')].find(
          (button) => button.textContent.trim() === 'Неделя'
        )
        if (weekButton) weekButton.click()
        weekShown = Boolean(
          await waitUntil(
            () => document.querySelector('[title="UI smoke event"]'),
            6000
          )
        )

        const eventChip = document.querySelector('[title="UI smoke event"]')
        if (eventChip) eventChip.click()
        eventDetailFound = Boolean(
          await waitUntil(
            () =>
              document.querySelector('[role="dialog"]') &&
              document.body.innerText.includes('Запустить таймер')
                ? true
                : null,
            6000
          )
        )
        const detailClose = [...document.querySelectorAll('[role="dialog"] button')].find(
          (button) => button.textContent.trim() === 'Закрыть'
        )
        if (detailClose) detailClose.click()
        detailClosed = Boolean(
          await waitUntil(
            () => (document.querySelector('[role="dialog"]') === null ? true : null),
            6000
          )
        )

        const quickField = document.querySelector('input[placeholder^="Быстро:"]')
        if (quickField && setInput(quickField, 'завтра 15:00 Смоук встреча 45м')) {
          await new Promise((resolve) => setTimeout(resolve, 120))
          const form = quickField.closest('form')
          if (form) form.requestSubmit()
          const parsedEvent = await waitUntil(async () => {
            const list = await window.timetrack.events.upcoming(10)
            return list.find((item) => item.title === 'Смоук встреча') || null
          }, 6000)
          if (parsedEvent) {
            const startDate = new Date(parsedEvent.starts_at)
            const tomorrow = new Date()
            tomorrow.setDate(tomorrow.getDate() + 1)
            quickAddParsed =
              startDate.getDate() === tomorrow.getDate() &&
              startDate.getMonth() === tomorrow.getMonth() &&
              startDate.getHours() === 15 &&
              startDate.getMinutes() === 0 &&
              new Date(parsedEvent.ends_at).getTime() - startDate.getTime() ===
                45 * 60000
          }
        }

        let dayViewShown = false
        let dragCreated = false
        const dayButton = [...document.querySelectorAll('button')].find(
          (button) => button.textContent.trim() === 'День'
        )
        if (dayButton) dayButton.click()
        dayViewShown = Boolean(
          await waitUntil(
            () => document.querySelector('[data-calendar-view="day"]'),
            6000
          )
        )
        if (dayViewShown) {
          const dayColumn = document.querySelector(
            '[data-calendar-view="day"] [data-day-column]'
          )
          if (dayColumn) {
            const rect = dayColumn.getBoundingClientRect()
            const clientX = rect.left + 40
            const startY = rect.top + 10 * 48 + 6
            const endY = startY + 48
            dayColumn.dispatchEvent(
              new MouseEvent('mousedown', {
                bubbles: true,
                cancelable: true,
                button: 0,
                clientX,
                clientY: startY,
              })
            )
            window.dispatchEvent(
              new MouseEvent('mousemove', { bubbles: true, clientX, clientY: endY })
            )
            window.dispatchEvent(
              new MouseEvent('mouseup', { bubbles: true, clientX, clientY: endY })
            )
            dragCreated = Boolean(
              await waitUntil(() => document.querySelector('[role="dialog"]'), 4000)
            )
            if (dragCreated) {
              const cancelButton = [...document.querySelectorAll('[role="dialog"] button')].find(
                (button) => button.textContent.trim() === 'Отмена'
              )
              if (cancelButton) cancelButton.click()
              await waitUntil(
                () => (document.querySelector('[role="dialog"]') === null ? true : null),
                4000
              )
            }
          }
        }

        const managerButton = [...document.querySelectorAll('button')].find(
          (button) =>
            button.textContent.trim() === 'Календарь' &&
            button.className.includes('border-dashed')
        )
        if (managerButton) {
          managerButton.click()
          calendarManagerShown = Boolean(
            await waitUntil(
              () => (document.body.innerText.includes('Добавить календарь') ? true : null),
              6000
            )
          )
          const managerClose = [...document.querySelectorAll('[role="dialog"] button')].find(
            (button) => button.textContent.trim() === 'Закрыть'
          )
          if (managerClose) managerClose.click()
        }

        const settingsNav = await waitUntil(() =>
          [...document.querySelectorAll('button')].find(
            (button) => button.textContent.trim() === 'Настройки'
          )
        )
        if (settingsNav) settingsNav.click()

        let themeLight = false
        let themeDark = false
        const themeButton = await waitUntil(
          () => document.querySelector('[data-theme-option="dark"]'),
          6000
        )
        if (themeButton) {
          const startBackground = getComputedStyle(
            document.documentElement
          ).getPropertyValue('--background')
          themeButton.click()
          themeDark = Boolean(
            await waitUntil(() => {
              const current = getComputedStyle(
                document.documentElement
              ).getPropertyValue('--background')
              return document.documentElement.dataset.theme === 'dark' &&
                current !== startBackground
                ? true
                : null
            }, 4000)
          )
          const lightButton = document.querySelector('[data-theme-option="light"]')
          if (lightButton) lightButton.click()
          themeLight = Boolean(
            await waitUntil(() => {
              const current = getComputedStyle(
                document.documentElement
              ).getPropertyValue('--background')
              return document.documentElement.dataset.theme === 'light' &&
                current === startBackground
                ? true
                : null
            }, 4000)
          )
        }

        const notesNav = [...document.querySelectorAll('button')].find(
          (button) => button.textContent.trim() === 'Заметки'
        )
        if (notesNav) notesNav.click()
        const newNoteButton = await waitUntil(() =>
          [...document.querySelectorAll('button')].find(
            (button) => button.textContent.trim() === 'Новая заметка'
          )
        )
        let notesPageWorks = false
        if (newNoteButton) {
          newNoteButton.click()
          const noteField = await waitUntil(() => {
            const field = document.querySelector(
              'textarea[placeholder^="Пишите в Markdown"]'
            )
            return field && field.value === '' ? field : null
          })
          if (noteField) {
            const noteSetter = Object.getOwnPropertyDescriptor(
              window.HTMLTextAreaElement.prototype,
              'value'
            ).set
            if (noteSetter) {
              noteSetter.call(noteField, '# UI smoke note')
              noteField.dispatchEvent(new Event('input', { bubbles: true }))
            }
            notesPageWorks = Boolean(
              await waitUntil(async () => {
                const preview = document.querySelector('.markdown-body')
                const items = await window.timetrack.notes.list()
                return preview &&
                  preview.textContent.includes('UI smoke note') &&
                  items.some((item) => item.body_md.includes('UI smoke note'))
                  ? true
                  : null
              }, 6000)
            )
          }
        }

        const sectionsNav = [...document.querySelectorAll('button')].find(
          (button) => button.textContent.trim() === 'Разделы'
        )
        if (sectionsNav) sectionsNav.click()
        const sectionsPageFound = Boolean(
          await waitUntil(
            () => (document.body.innerText.includes('Личные коллекции') ? true : null),
            6000
          )
        )
        let sectionItemCreated = false
        if (sectionsPageFound) {
          const addItemButton = [...document.querySelectorAll('button')].find(
            (button) => button.textContent.trim() === 'Добавить запись'
          )
          if (addItemButton) addItemButton.click()
          const itemDialog = await waitUntil(() =>
            [...document.querySelectorAll('[role="dialog"]')].find((element) =>
              element.innerText.includes('Новая запись')
            )
          )
          if (itemDialog) {
            const titleField = itemDialog.querySelector('input[placeholder="Название записи"]')
            if (titleField && setInput(titleField, 'UI smoke book')) {
              const saveButton = [...itemDialog.querySelectorAll('button')].find(
                (button) => button.textContent.trim() === 'Добавить запись'
              )
              if (saveButton) saveButton.click()
            }
            sectionItemCreated = Boolean(
              await waitUntil(async () => {
                const books = (await window.timetrack.sections.list()).find(
                  (section) => section.name === 'Книги'
                )
                if (!books) return null
                const items = await window.timetrack.sections.items(books.id)
                return items.some((item) => item.title === 'UI smoke book') ? true : null
              }, 6000)
            )
          }
        }

        let sectionTemplateCreated = false
        if (sectionsPageFound) {
          const newSectionButton = [...document.querySelectorAll('button')].find(
            (button) => button.textContent.trim() === 'Новый раздел'
          )
          if (newSectionButton) newSectionButton.click()
          const sectionDialog = await waitUntil(() =>
            [...document.querySelectorAll('[role="dialog"]')].find((element) =>
              element.innerText.includes('Новый раздел') && element.innerText.includes('Шаблон')
            )
          )
          if (sectionDialog) {
            const filmTemplate = [...sectionDialog.querySelectorAll('button')].find(
              (button) => button.textContent.includes('Фильмы')
            )
            if (filmTemplate) filmTemplate.click()
            const createSectionButton = await waitUntil(() => {
              const button = [...sectionDialog.querySelectorAll('button')].find(
                (item) => item.textContent.trim() === 'Создать раздел'
              )
              return button && !button.disabled ? button : null
            }, 3000)
            if (createSectionButton) createSectionButton.click()
            sectionTemplateCreated = Boolean(
              await waitUntil(async () => {
                const list = await window.timetrack.sections.list()
                const films = list.find((section) => section.name === 'Фильмы')
                return films &&
                  films.fields.some((field) => field.label === 'Режиссёр') &&
                  films.status_colors['Хочу посмотреть'] === '#5B7CFF'
                  ? true
                  : null
              }, 6000)
            )
          }
        }

        let sectionItemEdited = false
        let sectionItemViewed = false
        if (sectionTemplateCreated) {
          const addFilmButton = [...document.querySelectorAll('button')].find(
            (button) => button.textContent.trim() === 'Добавить запись'
          )
          if (addFilmButton) addFilmButton.click()
          const filmDialog = await waitUntil(() =>
            [...document.querySelectorAll('[role="dialog"]')].find((element) =>
              element.innerText.includes('Новая запись в «Фильмы»')
            )
          )
          if (filmDialog) {
            const titleField = filmDialog.querySelector('input[placeholder="Название записи"]')
            const tagsField = filmDialog.querySelector(
              'input[placeholder="через запятую: классика, любимое"]'
            )
            if (titleField) setInput(titleField, 'UI smoke film')
            if (tagsField) setInput(tagsField, 'smoke, film')
            const favoriteField = filmDialog.querySelector('input[type="checkbox"]')
            if (favoriteField) favoriteField.click()
            const statusSelect = filmDialog.querySelector('select')
            if (statusSelect) {
              const descriptor = Object.getOwnPropertyDescriptor(
                window.HTMLSelectElement.prototype,
                'value'
              )
              if (descriptor && descriptor.set) {
                descriptor.set.call(statusSelect, 'Просмотрено')
                statusSelect.dispatchEvent(new Event('change', { bubbles: true }))
              }
            }
            const fileTab = [...filmDialog.querySelectorAll('button')].find(
              (button) => button.textContent.includes('Файл')
            )
            if (fileTab) fileTab.click()
            const fileField = await waitUntil(
              () => filmDialog.querySelector('input[type="file"]'),
              2000
            )
            if (fileField) {
              const transfer = new DataTransfer()
              transfer.items.add(
                new File([smokeImageBytes], 'ui-smoke-crop.png', { type: 'image/png' })
              )
              fileField.files = transfer.files
              fileField.dispatchEvent(new Event('change', { bubbles: true }))
              await waitUntil(
                () => (filmDialog.innerText.includes('Кроп 3:4') ? true : null),
                3000
              )
              const zoomField = filmDialog.querySelector('input[type="range"]')
              if (zoomField) {
                const descriptor = Object.getOwnPropertyDescriptor(
                  window.HTMLInputElement.prototype,
                  'value'
                )
                if (descriptor && descriptor.set) {
                  descriptor.set.call(zoomField, '1.4')
                  zoomField.dispatchEvent(new Event('input', { bubbles: true }))
                }
              }
            }
            const saveFilmButton = await waitUntil(() => {
              const button = [...filmDialog.querySelectorAll('button')].find(
                (item) => item.textContent.trim() === 'Добавить запись'
              )
              return button && !button.disabled ? button : null
            }, 3000)
            if (saveFilmButton) saveFilmButton.click()
            sectionItemEdited = Boolean(
              await waitUntil(async () => {
                const list = await window.timetrack.sections.list()
                const films = list.find((section) => section.name === 'Фильмы')
                if (!films) return null
                const items = await window.timetrack.sections.items(films.id)
                const film = items.find((item) => item.title === 'UI smoke film')
                return film &&
                  film.tags.join(',') === 'smoke,film' &&
                  film.favorite &&
                  film.status === 'Просмотрено' &&
                  film.cover_url?.startsWith('mangostep-asset://covers/')
                  ? true
                  : null
              }, 6000)
            )
            const filmCard = await waitUntil(() =>
              [...document.querySelectorAll('button')].find((button) =>
                button.textContent.includes('UI smoke film')
              )
            )
            if (filmCard) {
              filmCard.click()
              sectionItemViewed = Boolean(
                await waitUntil(() => {
                  const dialog = [...document.querySelectorAll('[role="dialog"]')].find(
                    (element) => element.innerText.includes('Просмотр записи в разделе «Фильмы»')
                  )
                  return dialog &&
                    dialog.innerText.includes('Избранное') &&
                    dialog.innerText.includes('#smoke')
                    ? true
                    : null
                }, 4000)
              )
              const closeButton = [...document.querySelectorAll('[role="dialog"] button')].find(
                (button) => button.textContent.trim() === 'Закрыть'
              )
              if (closeButton) closeButton.click()
            }
          }
        }

        let sectionBulkUpdated = false
        if (sectionItemEdited) {
          const filmCard = await waitUntil(() => {
            const card = [...document.querySelectorAll('div')].find(
              (element) =>
                element.textContent.includes('UI smoke film') &&
                element.querySelector('input[type="checkbox"]')
            )
            return card ?? null
          })
          const filmCheckbox = filmCard?.querySelector('input[type="checkbox"]')
          if (filmCheckbox) {
            filmCheckbox.click()
            const bulkBarVisible = await waitUntil(
              () => (document.body.innerText.includes('Выбрано: 1') ? true : null),
              3000
            )
            if (bulkBarVisible) {
              const bulkSelect = [...document.querySelectorAll('select')].find((select) =>
                [...select.options].some((option) => option.value === '__none')
              )
              if (bulkSelect) {
                const descriptor = Object.getOwnPropertyDescriptor(
                  window.HTMLSelectElement.prototype,
                  'value'
                )
                if (descriptor && descriptor.set) {
                  descriptor.set.call(bulkSelect, '__none')
                  bulkSelect.dispatchEvent(new Event('change', { bubbles: true }))
                }
              }
              sectionBulkUpdated = Boolean(
                await waitUntil(async () => {
                  const list = await window.timetrack.sections.list()
                  const films = list.find((section) => section.name === 'Фильмы')
                  if (!films) return null
                  const items = await window.timetrack.sections.items(films.id)
                  const film = items.find((item) => item.title === 'UI smoke film')
                  return film && film.status === null ? true : null
                }, 6000)
              )
            }
          }
        }

        const uploadedCover = await window.timetrack.sections
          .uploadCoverData({ name: 'ui-smoke-upload.png', data: smokeImageBytes })
          .catch(() => null)
        const coverUpload = Boolean(uploadedCover?.url.startsWith('mangostep-asset://covers/'))
        const coverProtocol = Boolean(
          await waitUntil(
            () =>
              new Promise((resolve) => {
                const image = new Image()
                image.onload = () => resolve(true)
                image.onerror = () => resolve(false)
                image.src = uploadedCover?.url ?? 'mangostep-asset://covers/ui-smoke.png'
              }),
            3000
          )
        )

        return {
          api: typeof window.timetrack,
          rootChildren: root ? root.childElementCount : 0,
          text: document.body.innerText.slice(0, 400),
          page: document.title,
          dbMode: info.dbMode,
          pgVersion: info.pgVersion,
          pomodoro: started.active === true && focus.phase === 'work',
          noteMd: notedTask?.note_md === '# Готово\\n\\n- [x] через IPC\\n\\n**ok**',
          noteRendered,
          dialogText,
          navFound,
          noteBtnFound,
          dialogMounted,
          autoSaved,
          closeSaved,
          dialogClosed,
          dirtyShown,
          savedShown,
          rafWorks,
          visibility,
          projectsBtnFound,
          projectsDialogFound,
          projectCreated,
          projectDeleted,
          taskQuickAddFound,
          taskQuickParsed,
          boardShown,
          timerPageFound,
          quickStartShown,
          quickStarted,
          quickStopped,
          calendarNavFound,
          calendarPage,
          monthViewFound,
          taskDeadlineShown,
          taskDeadlineOpened,
          eventCreated,
          weekShown,
          eventDetailFound,
          detailClosed,
          goalShown,
          quickAddParsed,
          dayViewShown,
          dragCreated,
          calendarManagerShown,
          projectsPageFound,
          notesCrud,
          notesPageWorks,
          sectionsPageFound,
          sectionItemCreated,
          sectionTemplateCreated,
          sectionItemEdited,
          sectionItemViewed,
          sectionBulkUpdated,
          coverUpload,
          coverProtocol,
          themeLight,
          themeDark
        }
      })()
    `);
		if (result.api !== "object" || result.rootChildren === 0 || !result.text.trim() || !result.pomodoro || !result.noteMd || !result.noteRendered || !result.dialogText || !result.autoSaved || !result.closeSaved || !result.dialogClosed || !result.dirtyShown || !result.savedShown || !result.rafWorks || !result.projectsPageFound || !result.projectsDialogFound || !result.projectCreated || !result.projectDeleted || !result.taskQuickAddFound || !result.taskQuickParsed || !result.boardShown || !result.timerPageFound || !result.quickStartShown || !result.quickStarted || !result.quickStopped || !result.calendarNavFound || !result.calendarPage || !result.monthViewFound || !result.taskDeadlineShown || !result.taskDeadlineOpened || !result.eventCreated || !result.weekShown || !result.eventDetailFound || !result.detailClosed || !result.goalShown || !result.quickAddParsed || !result.dayViewShown || !result.dragCreated || !result.calendarManagerShown || !result.notesCrud || !result.notesPageWorks || !result.sectionsPageFound || !result.sectionItemCreated || !result.sectionTemplateCreated || !result.sectionItemEdited || !result.sectionItemViewed || !result.sectionBulkUpdated || !result.coverUpload || !result.coverProtocol || !result.themeLight || !result.themeDark) throw new Error(`Renderer did not mount: ${JSON.stringify(result)}`);
		console.log(`UI_SMOKE_OK ${JSON.stringify(result)}`);
		window.destroy();
		await new Promise((resolve) => setTimeout(resolve, 150));
		try {
			fs.rmSync(app.getPath("userData"), {
				recursive: true,
				force: true
			});
		} catch {}
		app.exit(0);
	} catch (error) {
		console.error("UI_SMOKE_FAIL", error);
		app.exit(1);
	}
};
var bootstrap = async () => {
	const vaultPath = await prepareVault(smoke || uiSmoke);
	setAppInfo({
		version: app.getVersion(),
		platform: process.platform,
		dbMode: "markdown",
		dbHost: "",
		dbPort: 0,
		database: "Markdown",
		dataDir: vaultPath,
		pgVersion: "Markdown",
		fallbackReason: null,
		vaultPath
	});
	registerCoverProtocol();
	await timerService.refresh();
	startGitHubAutoBackup(vaultPath);
	if (!smoke) await pomodoroService.init();
	if (smoke) {
		await runSmoke(vaultPath);
		return;
	}
	registerIpc();
	onTimerChanged(() => {
		const state = timerService.getCached();
		if (state) broadcastTimer(state);
		refreshTray();
	});
	onPomodoroChanged(() => broadcastPomodoro(pomodoroService.getView()));
	const window = createMainWindow();
	if (uiSmoke) {
		await runUiSmoke(window, vaultPath);
		return;
	}
	createTray();
	registerShortcuts();
	setInterval(() => {
		const state = timerService.getCached();
		if (state?.segment_started_at) tickTray();
	}, 1e3);
	if (process.platform !== "darwin") Menu.setApplicationMenu(null);
}
if (!app.requestSingleInstanceLock()) app.quit();
else {
	app.on("second-instance", () => showMainWindow());
	app.whenReady().then(async () => {
		try {
			await bootstrap();
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error);
			log.error("Failed to start MangoStep", error);
			if (!smoke) dialog.showErrorBox("MangoStep не смог запуститься", `${message}\n\nЛоги: ${path.join(app.getPath("userData"), "logs", "main.log")}`);
			else console.error("SMOKE_FAIL", message);
			app.exit(1);
		}
	});
	app.on("activate", () => showMainWindow());
	app.on("window-all-closed", () => {
		if (process.platform !== "darwin") app.quit();
	});
	let quitting = false;
	app.on("before-quit", (event) => {
		setAllowClose(true);
		if (quitting) return;
		event.preventDefault();
		quitting = true;
		(async () => {
			try {
				unregisterShortcuts();
				stopGitHubAutoBackup();
				pomodoroService.shutdown();
				destroyTray();
			} catch (error) {
				log.warn("Cleanup failed", error);
			} finally {
				app.quit();
			}
		})();
	});
	process.on("SIGINT", () => app.quit());
	process.on("SIGTERM", () => app.quit());
}
