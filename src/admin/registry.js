/**
 * THE LIST OF ADMIN TABS.
 *
 * To add a tab:
 *   1. make a file in src/admin/tabs/ (copy any small one, e.g. Reports.jsx)
 *   2. add one line below.
 * To remove a tab: delete its line. To rename: change `label`. Order here = order on screen.
 */
import { lazy } from 'react';

// The headings of the side menu. Every tab names its `group`; one without a group is listed under the last heading.
export const GROUPS = [
  ['sell', 'Store'],
  ['people', 'Students'],
  ['content', 'Content'],
  ['safety', 'Safety'],
  ['site', 'Website'],
];

export const TABS = [
  { id: 'courses', group: 'sell', desc: 'Add, edit and manage everything you sell', label: 'Products', icon: 'box', component: lazy(() => import('./tabs/Courses.jsx')) },
  { id: 'video-lectures', group: 'sell', desc: 'Manage the lectures, notes and books of your Paid Courses (add a playlist, reorder, remove)', label: 'Video lectures', icon: 'video', component: lazy(() => import('./tabs/VideoLectures.jsx')) },
  { id: 'ranking', group: 'sell', desc: 'Drag products into the order shown on the home page', label: 'Home order', icon: 'sort', component: lazy(() => import('./tabs/Ranking.jsx')) },
  { id: 'students', group: 'people', desc: 'Search students and give or take away products', label: 'Students', icon: 'users', component: lazy(() => import('./tabs/Students.jsx')) },
  { id: 'orders', group: 'sell', desc: 'Every payment, with a check against Cashfree', label: 'Payments', icon: 'card', component: lazy(() => import('./tabs/Orders.jsx')) },
  { id: 'reports', group: 'people', desc: 'Problems students have sent you', label: 'Reports', icon: 'chat', badge: 'reports', component: lazy(() => import('./tabs/Reports.jsx')) },
  { id: 'microsheet', group: 'content', desc: 'See and edit the A4-boxes micro format of Important Questions products', label: 'Microsheet', icon: 'sheet', component: lazy(() => import('./tabs/Microsheet.jsx')) },
  { id: 'micro-access', group: 'people', desc: 'Who has the micro format, filter by subject, switch access on or off', label: 'Micro access', icon: 'key', component: lazy(() => import('./tabs/MicroAccess.jsx')) },
  { id: 'syllabus', group: 'content', desc: 'Paste a subject syllabus as text and upload it to the website', label: 'Syllabus', icon: 'book', component: lazy(() => import('./tabs/Syllabus.jsx')) },
  { id: 'leakcheck', group: 'safety', desc: 'Found a shared Micro sheet? Type the small code from its corner to see whose it is and block that student', label: 'Leak check', icon: 'eye', component: lazy(() => import('./tabs/LeakCheck.jsx')) },
  { id: 'ipblock', group: 'safety', desc: 'Block a bad IP address from login, payments and PDFs', label: 'IP block', icon: 'shield', component: lazy(() => import('./tabs/IpBlock.jsx')) },
  { id: 'sitelook', group: 'site', desc: 'Change the home page photo and switch the ant and butterfly on or off', label: 'Site look', icon: 'image', component: lazy(() => import('./tabs/SiteLook.jsx')) },
  { id: 'notices', group: 'content', desc: 'Show or hide the notice board and admit card, and add your own notices', label: 'Notice board', icon: 'bell', component: lazy(() => import('./tabs/NoticeBoard.jsx')) },
  { id: 'alerts', group: 'content', desc: 'Alerts on the phones of students: new JUT notices by themselves, or a message of yours', label: 'Phone alerts', icon: 'bell', component: lazy(() => import('./tabs/Alerts.jsx')) },
  { id: 'resume-designs', group: 'content', desc: 'Add, preview and delete resume designs written in HTML and CSS', label: 'Resume designs', icon: 'file', component: lazy(() => import('./tabs/ResumeDesigns.jsx')) },
  { id: 'errors', group: 'site', desc: 'See what broke for visitors and check that the server is answering', label: 'Error report', icon: 'bolt', component: lazy(() => import('./tabs/Errors.jsx')) },
  { id: 'maintenance', group: 'site', desc: 'Close the website for everyone while you update it', label: 'Maintenance', icon: 'tools', component: lazy(() => import('./tabs/Maintenance.jsx')) },
  { id: 'd2d-pyq', group: 'people', desc: 'Open every D2D PYQ year for a student by Gmail', label: 'D2D PYQ Access', icon: 'unlock', component: lazy(() => import('./tabs/D2dAccess.jsx')) },
  { id: 'guide', group: 'site', desc: 'Notes and help', label: 'Guide', icon: 'help', component: lazy(() => import('./tabs/Dashboard.jsx')) },
];
