/**
 * THE LIST OF ADMIN TABS.
 *
 * To add a tab:
 *   1. make a file in src/admin/tabs/ (copy any small one, e.g. Reports.jsx)
 *   2. add one line below.
 * To remove a tab: delete its line. To rename: change `label`. Order here = order on screen.
 */
import { lazy } from 'react';

export const TABS = [
  { id: 'courses', desc: 'Add, edit and manage everything you sell', label: 'Products', icon: 'box', component: lazy(() => import('./tabs/Courses.jsx')) },
  { id: 'video-lectures', desc: 'Manage the lectures, notes and books of your Paid Courses (add a playlist, reorder, remove)', label: 'Video lectures', icon: 'video', component: lazy(() => import('./tabs/VideoLectures.jsx')) },
  { id: 'ranking', desc: 'Drag products into the order shown on the home page', label: 'Home order', icon: 'sort', component: lazy(() => import('./tabs/Ranking.jsx')) },
  { id: 'students', desc: 'Search students and give or take away products', label: 'Students', icon: 'users', component: lazy(() => import('./tabs/Students.jsx')) },
  { id: 'orders', desc: 'Every payment, with a check against Cashfree', label: 'Payments', icon: 'card', component: lazy(() => import('./tabs/Orders.jsx')) },
  { id: 'reports', desc: 'Problems students have sent you', label: 'Reports', icon: 'flag', badge: 'reports', component: lazy(() => import('./tabs/Reports.jsx')) },
  { id: 'microsheet', desc: 'See and edit the A4-boxes micro format of Important Questions products', label: 'Microsheet', icon: 'sheet', component: lazy(() => import('./tabs/Microsheet.jsx')) },
  { id: 'micro-access', desc: 'Who has the micro format, filter by subject, switch access on or off', label: 'Micro access', icon: 'users', component: lazy(() => import('./tabs/MicroAccess.jsx')) },
  { id: 'syllabus', desc: 'Paste a subject syllabus as text and upload it to the website', label: 'Syllabus', icon: 'book', component: lazy(() => import('./tabs/Syllabus.jsx')) },
  { id: 'leakcheck', desc: 'Found a shared Micro sheet? Type the small code from its corner to see whose it is and block that student', label: 'Leak check', icon: 'search', component: lazy(() => import('./tabs/LeakCheck.jsx')) },
  { id: 'ipblock', desc: 'Block a bad IP address from login, payments and PDFs', label: 'IP block', icon: 'lock', component: lazy(() => import('./tabs/IpBlock.jsx')) },
  { id: 'sitelook', desc: 'Change the home page photo and switch the ant and butterfly on or off', label: 'Site look', icon: 'sheet', component: lazy(() => import('./tabs/SiteLook.jsx')) },
  { id: 'notices', desc: 'Show or hide the notice board and admit card, and add your own notices', label: 'Notice board', icon: 'flag', component: lazy(() => import('./tabs/NoticeBoard.jsx')) },
  { id: 'resume-designs', desc: 'Add, preview and delete resume designs written in HTML and CSS', label: 'Resume designs', icon: 'sheet', component: lazy(() => import('./tabs/ResumeDesigns.jsx')) },
  { id: 'errors', desc: 'See what broke for visitors and check that the server is answering', label: 'Error report', icon: 'bolt', component: lazy(() => import('./tabs/Errors.jsx')) },
  { id: 'maintenance', desc: 'Close the website for everyone while you update it', label: 'Maintenance', icon: 'tools', component: lazy(() => import('./tabs/Maintenance.jsx')) },
  { id: 'd2d-pyq', desc: 'Open every D2D PYQ year for a student by Gmail', label: 'D2D PYQ Access', icon: 'lock', component: lazy(() => import('./tabs/D2dAccess.jsx')) },
  { id: 'teaching', desc: 'Open a PDF or PowerPoint and show it page by page in class', label: 'Teaching', icon: 'book', component: lazy(() => import('./tabs/Teaching.jsx')) },
  { id: 'guide', desc: 'Notes and help', label: 'Guide', icon: 'book', component: lazy(() => import('./tabs/Dashboard.jsx')) },
];
