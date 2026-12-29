<<<<<<< HEAD
# SplitEasy – Shared Expenses Manager
 
## What is this project?
 
SplitEasy is a web app for people who share costs, such as friends on a trip, flatmates or a team.
Each person adds what they paid. The app works out who owes whom and how to settle up with few payments.
 
It is built with plain HTML, CSS and JavaScript. The 3D chart uses the three.js library.
 
### Features
 
- **Groups:** 2 to 10 people per group, with a choice of 20 currencies
- **Expenses:** add, edit, delete, undo, search, and filter by category or person
- **Four ways to split:** equally, by exact amounts, by percent, or by shares
- **Settle up:** combines debts into fewer payments and records payments that people make
- **3D balance chart:** blue columns rise for people who are owed money, red columns drop for people who owe
- **Spending charts:** totals by category and by person
- **Export:** copy a summary as text, or download a CSV file
- **Display:** light and dark themes, on phone and desktop
 
SplitEasy only keeps a record of payments. It does not move any money.
 
## What does each file do?
 
```
spliteasy-project/
├── index.html    page structure
├── style.css     design
├── app.js        everything the app does
└── README.md     this guide
```
 
### `index.html`
 
The page itself: the sidebar with groups, the area for the 3D chart, the key figures, the expense list and the side form.
It also loads the font, three.js, `style.css` and `app.js`.
 
### `style.css`
 
The look of the app: colours, text, spacing, buttons, forms, the dark theme and the phone layout.
The colours are at the top of the file, under `:root`.
 
### `app.js`
 
All the logic, in eight numbered sections:
 
| Section | What it does |
|---|---|
| 1. Money maths | Reads amounts, splits them to the cent, works out balances and payments |
| 2. Helpers and constants | Currencies, categories, icons and small shared functions |
| 3. Saving | Stores and loads the data, and holds the sample groups |
| 4. 3D balance chart | Draws and animates the columns and payment lines |
| 5. App state and drawing | Draws the dashboard, expense list, settle-up and spending charts |
| 6. Forms | Add and edit forms for expenses, payments and groups |
| 7. Events | Reacts to clicks, typing and keyboard shortcuts |
| 8. Start | Starts the app |
 
## How to run it
 
You need a modern browser (Chrome, Edge, Firefox or Safari) and an internet connection, because three.js and the font load from the web.
There is nothing to install or build.
 
### Option 1: Open the file
 
Double-click `index.html`.
 
### Option 2: VS Code with Live Server
 
1. In VS Code, choose **File > Open Folder** and select `spliteasy-project`.
2. Open Extensions (`Ctrl+Shift+X`, or `Cmd+Shift+X` on a Mac) and install **Live Server** by Ritwick Dey.
3. Right-click `index.html` and choose **Open with Live Server**.
 
The page reloads each time you save a change.
 
### Option 3: Python
 
Run this in the project folder, then open `http://localhost:5500`:
 
```
python -m http.server 5500
```
 
On a Mac, use `python3` instead of `python`.
 
## How to use it
 
1. Click **New group** and enter a name, a currency and the people.
2. Click **Add expense** and enter the amount, who paid and how to split it.
3. Check who owes whom under **Settle up**.
4. Click **Record** when someone has paid.
 
Keyboard shortcuts: `N` adds an expense, `/` jumps to search, `Esc` closes a form.
 
## How to change it
 
| To change | Edit |
|---|---|
| Page colours | `:root` at the top of `style.css` |
| 3D column colours | `BLUE` and `RED` in section 4 of `app.js` |
| Currencies | `CURRENCIES` in section 2 of `app.js` |
| Categories | `CATS` in section 2 of `app.js` |
| Sample groups | `sample()` in section 3 of `app.js` |
 
## Where is the data saved?
 
In your browser's local storage, on your device only. Clearing the browser's site data deletes it.
Each way of running the app keeps its own data, so groups you add with Live Server do not appear when you double-click `index.html`.
 
To share groups between people, connect an online database in section 3 of `app.js`.
 
=======
# spliteasy
Shared expenses manager with an interactive 3D balance chart. Split bills equally, by amount, percent or shares, and settle up in fewer payments. Built with HTML, CSS, JavaScript and three.js.
>>>>>>> 9e1aed4218cf1325ccd08ffa35afb2a86fd66303
