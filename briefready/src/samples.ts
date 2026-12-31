export interface Sample { name: string; text: string; reply: string }
/** Synthetic. No real client wrote these. */
export const SAMPLES: Sample[] = [
  { name: 'One-line request', text: 'Build a modern website quickly',
    reply: '1. 5 pages: Home, About, Menu, Gallery and Contact\n2. Customers should be able to book a table\n3. 30 January 2027\n4. I will send all the text and photos by 10 January 2027\n5. When I approve it on my phone\n\nBy modern we mean lots of white space and big photos.' },
  { name: 'Bakery email', text: 'Hi, I run a small bakery in Lucknow called Sweet Crumb. We need a simple website with a menu, photo gallery and a contact form. Maybe online ordering later, not sure. It should look professional, something like Theobroma. No login needed. I will send photos of our cakes. Need it before 15 January 2027 because we are opening a second shop. Budget is around 20k. My cousin says we should be on Google too. Thanks!',
    reply: 'We need 5 pages. Please add online ordering, and drop the gallery. The deadline is now 25 January 2027. My sister will write the text. Budget is ₹25,000. We also have a delivery van now.' },
  { name: 'College fest app', text: "Need an app for our college fest ASAP. Students should be able to register for events, see the schedule and get notifications. Android only. We don't want payments or chat. Ready by 05/02/2027. The design should pop!",
    reply: '1. Home, Events, Schedule and My Tickets\n2. 5 February 2027\n3. The media team will provide all content\n4. Not sure, I will ask the faculty coordinator' }
]
