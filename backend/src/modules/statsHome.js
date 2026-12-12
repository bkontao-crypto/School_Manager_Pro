const express=require("express"),db=require("../utils/db"),{wrap,HttpError}=require("../utils/http"),{permissionsFor}=require("../utils/permissions"),{requireRole}=require("../middleware/auth"),{isUuid}=require("../utils/validate"),router=express.Router();function isoDay(date){const d=date.getDay();return d===0?7:d}function hhmm(t){return String(t||"").slice(0,5)}async function childIdsForParent(userId,tenantId){return(await db.query(`SELECT sp.student_id FROM parent_accounts pa
       JOIN student_parents sp ON sp.tenant_id = pa.tenant_id AND sp.parent_id = pa.parent_id
       JOIN students s ON s.tenant_id = sp.tenant_id AND s.id = sp.student_id AND s.deleted_at IS NULL
      WHERE pa.user_id = $1 AND pa.tenant_id = $2`,[userId,tenantId])).rows.map(x=>x.student_id)}async function teacherRowForUser(tenantId,userId){return(await db.query(`SELECT t.id, t.first_name, t.last_name, t.email
       FROM teachers t JOIN users u ON u.tenant_id = t.tenant_id AND lower(u.email) = lower(t.email)
      WHERE u.id = $1 AND t.tenant_id = $2 LIMIT 1`,[userId,tenantId])).rows[0]||null}async function classesForTeacher(tenantId,teacherId){return teacherId?(await db.query(`SELECT DISTINCT c.id, c.name, c.level,
            (SELECT count(*) FROM students s
              WHERE s.tenant_id = c.tenant_id AND s.class_id = c.id AND s.deleted_at IS NULL) AS students
       FROM classes c
      WHERE c.tenant_id = $1 AND (
        EXISTS (SELECT 1 FROM class_teachers ct WHERE ct.class_id = c.id AND ct.teacher_id = $2)
        OR EXISTS (SELECT 1 FROM timetable_slots ts
                    WHERE ts.tenant_id = c.tenant_id AND ts.class_id = c.id AND ts.teacher_id = $2)
      )
      ORDER BY c.name`,[tenantId,teacherId])).rows:[]}async function allClasses(tenantId,limit=12){return(await db.query(`SELECT c.id, c.name, c.level,
            (SELECT count(*) FROM students s
              WHERE s.tenant_id = c.tenant_id AND s.class_id = c.id AND s.deleted_at IS NULL) AS students
       FROM classes c WHERE c.tenant_id = $1 ORDER BY c.name LIMIT $2`,[tenantId,limit])).rows}async function tenantBlock(tenantId,perms){const canPayments=perms.payments==="read"||perms.payments==="write",[counts,att,money]=await Promise.all([db.query(`SELECT (SELECT count(*) FROM students WHERE tenant_id = $1 AND deleted_at IS NULL) AS students,
              (SELECT count(*) FROM teachers WHERE tenant_id = $1) AS teachers,
              (SELECT count(*) FROM classes  WHERE tenant_id = $1) AS classes,
              (SELECT count(*) FROM grades   WHERE tenant_id = $1 AND status <> 'annulee') AS grades`,[tenantId]),db.query(`SELECT count(*) AS total,
              count(*) FILTER (WHERE status IN ('present', 'late')) AS present
         FROM attendances WHERE tenant_id = $1 AND date >= current_date - 29`,[tenantId]),canPayments?db.query(`SELECT COALESCE(SUM(p.amount), 0) AS collected,
                  (SELECT COALESCE(SUM(i.total), 0)
                     FROM student_invoices i
                    WHERE i.tenant_id = $1 AND i.status = 'emise'
                      AND COALESCE((SELECT SUM(a.amount) FROM payment_allocations a WHERE a.invoice_id = i.id), 0) < i.total) AS outstanding
             FROM payments p
            WHERE p.tenant_id = $1 AND p.status = 'paye'
              AND p.paid_at >= date_trunc('month', now())
              AND p.paid_at < date_trunc('month', now()) + interval '1 month'`,[tenantId]):Promise.resolve({rows:[{collected:null,outstanding:null}]})]),c=counts.rows[0],a=att.rows[0],total=Number(a.total);return{students:Number(c.students),teachers:Number(c.teachers),classes:Number(c.classes),grades:Number(c.grades),attendance_rate:total>0?Math.round(Number(a.present)/total*1e3)/10:null,payments:canPayments?{collected_month:Number(money.rows[0].collected),outstanding:Number(money.rows[0].outstanding)}:null}}async function scheduleBlock(tenantId,perms,audience){const canEvents=perms.events==="read"||perms.events==="write",canPayments=perms.payments==="read"||perms.payments==="write",[events,dues]=await Promise.all([canEvents?db.query(`SELECT e.id, e.title, e.category, e.starts_at, e.all_day, e.location
             FROM school_events e
            WHERE e.tenant_id = $1 AND e.starts_at >= now()
              AND (e.audience = 'tous' OR e.audience = $2)
            ORDER BY e.starts_at LIMIT 6`,[tenantId,audience]):Promise.resolve({rows:[]}),canPayments?db.query(`SELECT i.id, i.invoice_number, i.total::float8 AS total, i.due_on,
                  s.first_name || ' ' || s.last_name AS student_name
             FROM student_invoices i
             JOIN students s ON s.id = i.student_id AND s.tenant_id = i.tenant_id
            WHERE i.tenant_id = $1 AND i.status = 'emise'
              AND i.due_on IS NOT NULL AND i.due_on <= current_date + 30
            ORDER BY i.due_on LIMIT 6`,[tenantId]):Promise.resolve({rows:[]})]);return{events:events.rows,dues:dues.rows}}async function nextLessons(tenantId,classIds,dayOfWeek,limit=5){return classIds.length?(await db.query(`SELECT ts.id, ts.subject, ts.day_of_week, to_char(ts.start_time, 'HH24:MI') AS start_time,
            to_char(ts.end_time, 'HH24:MI') AS end_time, ts.room,
            c.name AS class_name, te.first_name || ' ' || te.last_name AS teacher_name
       FROM timetable_slots ts
       JOIN classes c ON c.id = ts.class_id AND c.tenant_id = ts.tenant_id
       LEFT JOIN teachers te ON te.id = ts.teacher_id AND te.tenant_id = ts.tenant_id
      WHERE ts.tenant_id = $1 AND ts.class_id = ANY($2::uuid[])
      ORDER BY ((ts.day_of_week - $3 + 7) % 7), ts.start_time
      LIMIT $4`,[tenantId,classIds,dayOfWeek,limit])).rows:[]}async function homeworkBlock(tenantId,classIds,limit=5){return classIds.length?(await db.query(`SELECT l.id, l.title, l.position, l.resource_url, l.created_at,
            c.title AS course_title, c.id AS course_id, cl.name AS class_name
       FROM lms_lessons l
       JOIN lms_courses c ON c.id = l.course_id AND c.tenant_id = l.tenant_id
       LEFT JOIN classes cl ON cl.id = c.class_id AND cl.tenant_id = c.tenant_id
      WHERE l.tenant_id = $1 AND c.status = 'publie' AND c.class_id = ANY($2::uuid[])
      ORDER BY l.created_at DESC, l.position
      LIMIT $3`,[tenantId,classIds,limit])).rows:[]}async function recentGrades(tenantId,studentIds,limit=5){return studentIds.length?(await db.query(`SELECT g.id, g.subject, g.evaluation_type, g.score::float8 AS score, g.coefficient::float8 AS coefficient,
            g.date, g.status, s.first_name || ' ' || s.last_name AS student_name
       FROM grades g JOIN students s ON s.id = g.student_id AND s.tenant_id = g.tenant_id
      WHERE g.tenant_id = $1 AND g.student_id = ANY($2::uuid[])
      ORDER BY g.date DESC NULLS LAST, g.created_at DESC LIMIT $3`,[tenantId,studentIds,limit])).rows:[]}async function quickCounters(tenantId,perms,opts){const{role,classIds,userId}=opts,scope=role==="teacher"?classIds:null,out={absences:null,grades:null,homework:null,messages:null};if(perms.attendances==="read"||perms.attendances==="write"||role==="teacher"){const r=await db.query(`SELECT count(*) AS n FROM attendances a
        WHERE a.tenant_id = $1 AND a.date = current_date AND a.status = 'absent'
          AND ($2::uuid[] IS NULL OR a.student_id IN (
                SELECT s.id FROM students s WHERE s.tenant_id = $1 AND s.class_id = ANY($2::uuid[])))`,[tenantId,scope]);out.absences=Number(r.rows[0].n)}if(perms.grades==="read"||perms.grades==="write"||role==="teacher"){const r=await db.query(`SELECT count(*) AS n FROM grades g
        WHERE g.tenant_id = $1 AND g.status = 'saisie'
          AND ($2::uuid[] IS NULL OR g.student_id IN (
                SELECT s.id FROM students s WHERE s.tenant_id = $1 AND s.class_id = ANY($2::uuid[])))`,[tenantId,scope]);out.grades=Number(r.rows[0].n)}if(perms.reports==="read"||perms.reports==="write"||role==="teacher"){const r=await db.query(`SELECT count(*) AS n FROM lms_lessons l
         JOIN lms_courses c ON c.id = l.course_id AND c.tenant_id = l.tenant_id
        WHERE l.tenant_id = $1 AND c.status = 'publie'
          AND ($2::uuid[] IS NULL OR c.class_id = ANY($2::uuid[]))`,[tenantId,scope]);out.homework=Number(r.rows[0].n)}if(perms.messages==="read"||perms.messages==="write")try{const r=await db.query(`SELECT count(*) AS n FROM conversation_participants p
           JOIN conversations c ON c.id = p.conversation_id AND c.tenant_id = $1
          WHERE p.tenant_id = $1 AND p.user_id = $2
            AND p.last_read_at < COALESCE((SELECT max(m.sent_at) FROM messages m WHERE m.conversation_id = c.id), now())`,[tenantId,userId]);out.messages=Number(r.rows[0].n)}catch(e){out.messages=null}return out}async function infoBlock(tenantId,perms,audience){return perms.events==="read"||perms.events==="write"?(await db.query(`SELECT e.id, e.title, e.category, e.starts_at
       FROM school_events e
      WHERE e.tenant_id = $1 AND e.starts_at >= now()
        AND (e.audience = 'tous' OR e.audience = $2)
      ORDER BY e.starts_at LIMIT 3`,[tenantId,audience])).rows:[]}router.get("/home",wrap(async(req,res)=>{const t=req.tenantId,role=req.user.role;if(role==="superadmin"){const r=await db.query(`SELECT (SELECT count(*) FROM tenants) AS tenants,
              (SELECT count(*) FROM tenants WHERE status = 'active') AS active_tenants,
              (SELECT count(*) FROM users WHERE role = 'superadmin') AS platform_admins`);return res.json({data:{profile:"superadmin",scope:"platform",headline:"Pilotage de la plateforme",tiles:[{key:"tenants",label:"Établissements",value:Number(r.rows[0].tenants),tone:"blue",icon:"fa-solid fa-school"},{key:"active",label:"Actifs",value:Number(r.rows[0].active_tenants),tone:"green",icon:"fa-solid fa-circle-check"},{key:"admins",label:"Super administrateurs",value:Number(r.rows[0].platform_admins),tone:"violet",icon:"fa-solid fa-user-shield"}],sections:[]}})}if(role==="parent"){const ids=await childIdsForParent(req.user.id,t);if(!ids.length)return res.json({data:{profile:"parent",headline:"Bienvenue",children:[],tiles:[],sections:[],needs_child:!0}});let childId=req.query.child_id;if(childId){if(!isUuid(childId)||!ids.includes(childId))throw new HttpError(404,"Enfant introuvable.")}else childId=ids[0];const kids=await db.query(`SELECT s.id, s.matricule, s.first_name, s.last_name, c.name AS class_name, c.id AS class_id,
              EXISTS (SELECT 1 FROM student_photos ph WHERE ph.tenant_id = s.tenant_id AND ph.student_id = s.id) AS has_photo
         FROM students s LEFT JOIN classes c ON c.id = s.class_id AND c.tenant_id = s.tenant_id
        WHERE s.tenant_id = $1 AND s.id = ANY($2::uuid[]) AND s.deleted_at IS NULL
        ORDER BY s.last_name, s.first_name`,[t,ids]),klass=kids.rows.find(k=>k.id===childId)||kids.rows[0],[att,grades2,pay,lessons2,homework2]=await Promise.all([db.query(`SELECT count(*) AS total, count(*) FILTER (WHERE status IN ('present', 'late')) AS present,
                count(*) FILTER (WHERE status = 'absent') AS absent
           FROM attendances WHERE tenant_id = $1 AND student_id = $2 AND date >= current_date - 29`,[t,childId]),recentGrades(t,[childId],5),db.query(`SELECT COALESCE(SUM(i.total), 0)::float8 AS invoiced,
                COALESCE((SELECT SUM(a.amount) FROM payment_allocations a
                            JOIN payments p ON p.id = a.payment_id AND p.tenant_id = a.tenant_id
                           WHERE p.student_id = $2 AND a.tenant_id = $1), 0)::float8 AS paid
           FROM student_invoices i
          WHERE i.tenant_id = $1 AND i.student_id = $2 AND i.status = 'emise'`,[t,childId]),klass.class_id?nextLessons(t,[klass.class_id],isoDay(new Date),4):Promise.resolve([]),klass.class_id?homeworkBlock(t,[klass.class_id],5):Promise.resolve([])]),total=Number(att.rows[0].total),inv=Number(pay.rows[0].invoiced),paid=Number(pay.rows[0].paid);return res.json({data:{profile:"parent",headline:`Espace de ${klass.first_name} ${klass.last_name}`,children:kids.rows,child_id:childId,tiles:[{key:"attendance",label:"Présence (30 j)",value:total?`${Math.round(Number(att.rows[0].present)/total*1e3)/10} %`:"—",tone:"green",icon:"fa-solid fa-calendar-check"},{key:"absences",label:"Absences",value:Number(att.rows[0].absent),tone:"orange",icon:"fa-solid fa-user-clock"},{key:"grades",label:"Notes récentes",value:grades2.length,tone:"violet",icon:"fa-solid fa-pen-ruler"},{key:"balance",label:"Solde dû",value:Math.max(0,Math.round((inv-paid)*100)/100),tone:"blue",icon:"fa-solid fa-wallet",money:!0}],sections:[{key:"lessons",title:"Prochains cours",items:lessons2.map(l=>({title:l.subject,meta:`${l.class_name} · ${hhmm(l.start_time)}–${hhmm(l.end_time)}`,extra:l.room||"",day:l.day_of_week}))},{key:"homework",title:"Devoirs et travaux",items:homework2.map(h=>({title:h.title,meta:`${h.course_title}${h.class_name?` · ${h.class_name}`:""}`,date:h.created_at}))},{key:"grades",title:"Dernières notes",items:grades2.map(g=>({title:g.subject,meta:g.evaluation_type||"Évaluation",value:g.score,date:g.date}))}]}})}const perms=await permissionsFor(t,req.user.role),base=await tenantBlock(t,perms),day=isoDay(new Date);let profile="admin";const extraSections=[];let myClasses=[];if(role==="teacher"){profile="teacher";const me=await teacherRowForUser(t,req.user.id);myClasses=await classesForTeacher(t,me&&me.id)}else role==="accountant"?profile="accountant":role==="gerant"?profile="gerant":role==="staff"?profile="staff":role==="user"&&(profile="user");let lessons=[];role==="teacher"&&(lessons=await nextLessons(t,myClasses.map(c=>c.id),day,5));let homework=[];if(perms.reports==="read"||perms.reports==="write"||role==="teacher"||role==="admin"){const hwClasses=role==="teacher"?myClasses.map(c=>c.id):(await db.query("SELECT id FROM classes WHERE tenant_id = $1 ORDER BY name LIMIT 200",[t])).rows.map(c=>c.id);homework=await homeworkBlock(t,hwClasses,5)}let grades=[];if(perms.grades==="read"||perms.grades==="write"){const ids=role==="teacher"?await db.query(`SELECT s.id FROM students s WHERE s.tenant_id = $1 AND s.deleted_at IS NULL
             AND (s.class_id = ANY($2::uuid[])) LIMIT 500`,[t,myClasses.map(c=>c.id)]):await db.query("SELECT s.id FROM students s WHERE s.tenant_id = $1 AND s.deleted_at IS NULL LIMIT 50",[t]);grades=await recentGrades(t,ids.rows.map(r=>r.id),5)}let unread=null;if(perms.messages==="read"||perms.messages==="write")try{const r=await db.query(`SELECT count(*) AS n FROM conversation_participants p
           JOIN conversations c ON c.id = p.conversation_id AND c.tenant_id = $1
          WHERE p.tenant_id = $1 AND p.user_id = $2
            AND p.last_read_at < COALESCE((SELECT max(m.sent_at) FROM messages m WHERE m.conversation_id = c.id), now())`,[t,req.user.id]);unread=Number(r.rows[0].n)}catch(e){unread=null}const sched=await scheduleBlock(t,perms,role==="teacher"?"enseignants":"tous"),counters=await quickCounters(t,perms,{role,classIds:myClasses.map(c=>c.id),userId:req.user.id}),info=await infoBlock(t,perms,role==="teacher"?"enseignants":"tous");let classCards=myClasses;role!=="teacher"&&(perms.classes==="read"||perms.classes==="write"||role==="admin"||role==="gerant")&&(classCards=await allClasses(t,8));const tiles=[];if(profile==="accountant")tiles.push({key:"collected",label:"Encaissé ce mois",value:base.payments?base.payments.collected_month:0,tone:"green",icon:"fa-solid fa-sack-dollar",money:!0},{key:"outstanding",label:"Impayés",value:base.payments?base.payments.outstanding:0,tone:"orange",icon:"fa-solid fa-file-invoice-dollar",money:!0},{key:"students",label:"Élèves",value:base.students,tone:"blue",icon:"fa-solid fa-user-group"},{key:"dues",label:"Échéances 30 j",value:sched.dues.length,tone:"violet",icon:"fa-solid fa-calendar-day"});else if(profile==="teacher"){let myGrades=0;if(myClasses.length){const g=await db.query(`SELECT count(*) AS n FROM grades g JOIN students s ON s.id = g.student_id AND s.tenant_id = g.tenant_id
          WHERE g.tenant_id = $1 AND s.class_id = ANY($2::uuid[]) AND g.status <> 'annulee'`,[t,myClasses.map(c=>c.id)]);myGrades=Number(g.rows[0].n)}tiles.push({key:"classes",label:"Mes classes",value:myClasses.length,tone:"blue",icon:"fa-solid fa-chalkboard-user"},{key:"grades",label:"Notes saisies",value:myGrades,tone:"orange",icon:"fa-solid fa-pen-ruler"},{key:"attendance",label:"Présence (30 j)",value:base.attendance_rate===null?"—":`${String(base.attendance_rate).replace(".",",")} %`,tone:"green",icon:"fa-solid fa-clipboard-check"},{key:"unread",label:"Messages non lus",value:unread===null?"—":unread,tone:"violet",icon:"fa-regular fa-comment-dots"})}else tiles.push({key:"students",label:"Élèves inscrits",value:base.students,tone:"blue",icon:"fa-solid fa-user-group"},{key:"teachers",label:"Enseignants",value:base.teachers,tone:"green",icon:"fa-solid fa-chalkboard-user"},{key:"classes",label:"Classes",value:base.classes,tone:"orange",icon:"fa-solid fa-table-cells-large"},base.payments?{key:"collected",label:"Recettes ce mois",value:base.payments.collected_month,tone:"violet",icon:"fa-solid fa-sack-dollar",money:!0}:{key:"grades",label:"Notes saisies",value:base.grades,tone:"violet",icon:"fa-solid fa-pen-ruler"});return profile!=="accountant"&&profile!=="teacher"&&perms.payments==="read"&&extraSections.push({key:"dues",title:"Échéances à 30 jours",items:sched.dues.map(d=>({title:`Facture ${d.invoice_number}`,meta:d.student_name,value:d.total,money:!0,date:d.due_on}))}),sched.dues.length&&profile==="accountant"&&extraSections.unshift({key:"dues",title:"Échéances à 30 jours",items:sched.dues.map(d=>({title:`Facture ${d.invoice_number}`,meta:d.student_name,value:d.total,money:!0,date:d.due_on}))}),res.json({data:{profile,role,headline:profile==="teacher"?"Mon espace enseignant":profile==="accountant"?"Mon espace comptable":profile==="staff"?"Mon espace personnel":"Pilotage de l’établissement",tiles,metrics:base,my_classes:classCards,counters,info,sections:[{key:"lessons",title:"Prochains cours",items:lessons},{key:"homework",title:"Devoirs et travaux",items:homework.map(h=>({title:h.title,meta:`${h.course_title}${h.class_name?` · ${h.class_name}`:""}`,date:h.created_at}))},{key:"events",title:"Prochains événements",items:sched.events},{key:"grades",title:"Dernières notes",items:grades.map(g=>({title:g.subject,meta:`${g.student_name} · ${g.evaluation_type||"Évaluation"}`,value:g.score,date:g.date,status:g.status}))},...extraSections].filter(s=>Array.isArray(s.items)&&s.items.length),unread}})})),module.exports=router;
