# SmartStock - Development Roadmap & To-Do List

This document outlines the planned future enhancements for the SmartStock platform.

### Phase 1: Browser Persistence (Easy)
- [ ] Save `inventoryData` to `localStorage` in `App.jsx` on change.
- [ ] Save `activityLogs` to `localStorage` in `App.jsx` on change.
- [ ] Initialize state from `localStorage` on app load to ensure data survives page refreshes.

### Phase 2: Implement React Router (Medium)
- [ ] Install `react-router-dom`.
- [ ] Replace the custom `currentPage` state logic in `App.jsx` with a real router structure (`<BrowserRouter>`, `<Routes>`, `<Route>`).
- [ ] Update `Sidebar.jsx` and `Header.jsx` to use `<Link>` components for navigation, providing real URLs (e.g., `/dashboard`, `/inventory`).

### Phase 3: Export Functionality (Medium)
- [ ] Integrate a CSV generation library (like `react-csv` or `xlsx`).
- [ ] Add a "Download to Excel / CSV" button to the `Reports` and `Inventory` pages.
- [ ] Wire the buttons to parse the JSON array state into downloadable files.

### Phase 4: Full-Stack Integration (Hard/Advanced)
- [ ] Initialize a backend service (Node.js/Express, Python/FastAPI, etc.).
- [ ] Set up a real database (PostgreSQL, MongoDB).
- [ ] Replace the mocked `initialInventory` and `initialLogs` data in `src/data.js` with API fetch calls in a `useEffect`.

### Phase 5: Authentication Security (Hard/Advanced)
- [ ] Integrate an identity provider (Firebase Auth, Clerk, Auth0).
- [ ] Replace the mock Login page with an actual secure login flow.
- [ ] Implement Role-Based Access Control (RBAC) to conditionally render views depending on if the user is an Admin or Staff.
