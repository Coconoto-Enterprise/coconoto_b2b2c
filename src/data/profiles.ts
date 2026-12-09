import JacobPhoto from '../assets/team/Jacob.webp';
import JamiuPhoto from '../assets/team/Jamiu.webp';
import DanielPhoto from '../assets/team/Daniel.webp';
import MojolaoluwaPhoto from '../assets/team/Mojolaoluwa Abiodun Jolaoluwa.webp';
import PreciousCharlesPhoto from '../assets/team/Precious (Charles).webp';
import AbiolaPreciousPhoto from '../assets/team/Abiola Precious.webp';
import EnochPhoto from '../assets/team/enoch.webp';
import OluwatokeFaejiPhoto from '../assets/team/Oluwatoke Faeji.webp';
import TimilehinOluwayemiPhoto from '../assets/team/Oluwayemi.webp';
import KehindePhoto from '../assets/team/Kehinde Elizabeth OMITOYIN.webp';
import TaiwoPhoto from '../assets/team/taiwo omitoyin .webp';
import TunmisePhoto from '../assets/team/Oyeyode Tunmise.webp';

export interface Profile {
  id: string;
  firstName: string;
  middleName?: string;
  lastName: string;
  role: string;
  email: string;
  personalEmail?: string;
  phone: string;
  linkedIn?: string;
  profileImage: string;
  description: string;
  dateOfBirth?: string;
  courseOfStudy?: string;
  institution?: string;
  headshotUrl?: string;
}

export const profiles: Profile[] = [
  {
    id: 'jacob-abiodun',
    firstName: 'Jacob',
    middleName: 'Oluwayanmife',
    lastName: 'Abiodun',
    role: 'Founder / CEO',
    email: 'Jacob.abiodun@coconoto.africa',
    personalEmail: 'Jacobyanmife@gmail.com',
    phone: '+2348148609051',
    linkedIn:
      'https://www.linkedin.com/in/jacob-abiodun-0a2aa0109?utm_source=share&utm_campaign=share_via&utm_content=profile&utm_medium=android_app',
    profileImage: JacobPhoto,
    description:
      'Jacob Abiodun is an engineer, entrepreneur, and sustainability advocate. He holds a degree in Mechanical Engineering from FUTA and is focused on building technology-driven solutions for societal challenges through agritech and circular economy innovation.',
    dateOfBirth: 'November 13',
    courseOfStudy: 'Mechanical Engineering',
    institution: 'Federal University of Technology, Akure',
    headshotUrl: 'https://drive.google.com/open?id=1NNblACebm7GO-Krz8DjtU25QiwSjg-Sc'
  },
  {
    id: 'adetonajamiu',
    firstName: 'Jamiu',
    lastName: 'Adetona',
    role: 'Production R&D Engineer',
    email: 'adetona.jamiu@coconoto.africa',
    personalEmail: 'Adetonajamiu50@gmail.com',
    phone: '+2347068957675',
    linkedIn:
      'https://www.linkedin.com/in/adetona-jamiu-6bb6981b1?utm_source=share_via&utm_content=profile&utm_medium=member_android',
    profileImage: JamiuPhoto,
    description:
      'Designing the future of agritech hardware through end-to-end 3D CAD development, parametric modeling, and assembly verification. Jamiu bridges virtual engineering with practical fabrication to build patent-backed, high-efficiency industrial processing machinery.',
    dateOfBirth: 'June 18',
    courseOfStudy: 'Industrial and Production Engineering',
    institution: 'Federal University of Technology Akure',
    headshotUrl: 'https://drive.google.com/open?id=1LfWdsReigpW_udQpfX0fiV8ZBePAwGcQ'
  },
  {
    id: 'daniel-abiodun',
    firstName: 'Daniel',
    middleName: 'Iyanuoluwa',
    lastName: 'Abiodun',
    role: 'Head of Operations',
    email: 'daniel.iyanuoluwa@coconoto.africa',
    personalEmail: 'danieliyanuoluwa2@gmail.com',
    phone: '+2348108101319',
    profileImage: DanielPhoto,
    description:
      'A dedicated, hardworking, and results-driven professional with strong communication and organizational skills. Daniel enjoys learning new things, taking on challenges, and contributing positively wherever he works.',
    dateOfBirth: 'July 24',
    courseOfStudy: 'Sociology and Anthropology',
    institution: 'Obafemi Awolowo University',
    headshotUrl: 'https://drive.google.com/open?id=1pi4stBhXIxBDmOS_e08sqySbLn7rhbdX'
  },
  {
    id: 'mojolaoluwa-abiodun',
    firstName: 'Mojolaoluwa',
    middleName: 'Folagbade',
    lastName: 'Abiodun',
    role: 'Business Analyst',
    email: 'jola.abiodun@coconoto.africa',
    personalEmail: 'jolabiodun@gmail.com',
    phone: '+2347016547356',
    profileImage: MojolaoluwaPhoto,
    description:
      'A versatile writer and creative professional skilled in academic research writing, technical writing, creative brand strategy, and CV building, with a growing interest in business development.',
    dateOfBirth: 'June 20',
    courseOfStudy: 'Pure and Applied Chemistry',
    institution: 'Obafemi Awolowo University',
    headshotUrl: 'https://drive.google.com/open?id=19z_kzw85-RNN8E_Pf6oXaDDNtVTUD8YA'
  },
  {
    id: 'precious-charles',
    firstName: 'Precious',
    middleName: 'Omowunmi',
    lastName: 'Charles',
    role: 'Video Editor',
    email: 'precious.charles@coconoto.africa',
    personalEmail: 'preciouscharles.theva@gmail.com',
    phone: '+2349165387838',
    linkedIn: 'https://linktr.ee/PreciousCharles1',
    profileImage: PreciousCharlesPhoto,
    description:
      'Precious Charles is a video content editor for business owners and a business enthusiast who helps brands create memorable visual stories through editing and production support.',
    dateOfBirth: 'April 21',
    courseOfStudy: 'Economics',
    institution: 'Ambrose Alli University',
    headshotUrl: 'https://drive.google.com/open?id=1xeIUWI9YmCOpX4TdOngD6cdJgZ6UDxzD'
  },
  {
    id: 'precious-abiola',
    firstName: 'Precious',
    middleName: 'David',
    lastName: 'Abiola',
    role: 'Creative Director / Graphics Designer',
    email: 'precious.abiola@coconoto.africa',
    personalEmail: 'preciousabiola202726@gmail.com',
    phone: '+2348051243003',
    profileImage: AbiolaPreciousPhoto,
    description:
      'A creative, detail-oriented graphic designer with a strong eye for visual storytelling. Precious transforms ideas into engaging designs that enhance brand identity and support marketing campaigns.',
    dateOfBirth: 'December 26',
    courseOfStudy: 'Biochemistry',
    institution: 'Ladoke Akintola University of Technology',
    headshotUrl: 'https://drive.google.com/open?id=1a60Ol-MhQanFT36CERqdUzj_V4Stif9v'
  },
  {
    id: 'kehinde-elizabeth-omitoyin',
    firstName: 'Kehinde',
    middleName: 'Elizabeth',
    lastName: 'Omitoyin',
    role: 'Account Officer',
    email: 'kenny4omitoyin@gmail.com',
    phone: '+2347086961691',
    profileImage: KehindePhoto,
    description:
      'I have skills in event management and planning, critical thinking and effective communication. I have interest in numbers.',
    dateOfBirth: 'July 3',
    courseOfStudy: 'Banking and Finance',
    institution: 'University of Benin',
    headshotUrl: 'https://drive.google.com/open?id=17rQ5djF1pGXuolIrs5FnWlsUSzpPZh2-'
  },
  {
    id: 'taiwo-esther-omitoyin',
    firstName: 'Taiwo',
    middleName: 'Esther',
    lastName: 'Omitoyin',
    role: 'Head of Sales and Marketing',
    email: 'omitoyinesther@gmail.com',
    phone: '+2348099865166',
    profileImage: TaiwoPhoto,
    description:
      'I am friendly and easily motivated. Passionate about growth, leadership and self development.',
    dateOfBirth: 'July 3',
    courseOfStudy: 'Adult Education / English Literature',
    institution: 'University of Benin',
    headshotUrl: 'https://drive.google.com/open?id=1Bs-xGd8iUnbzx0qlSlsXf4pexq3xdYsL'
  },
  {
    id: 'enoch-bamigboye',
    firstName: 'Enoch',
    middleName: 'Ayomide',
    lastName: 'Bamigboye',
    role: 'Lead Software Developer',
    email: 'enoch.bamigboye@coconoto.africa',
    personalEmail: 'bamigboyeayomide095@gmail.com',
    phone: '+2349131678833',
    linkedIn: 'https://www.linkedin.com/in/bamigboye-enoch-5a82a8368',
    profileImage: EnochPhoto,
    description:
      "Computer Science graduate from Babcock University and software developer focused on web development, AI, automation, cybersecurity, and cloud computing.",
    dateOfBirth: 'August 8',
    courseOfStudy: 'Computer Science',
    institution: 'Babcock University',
    headshotUrl: 'https://drive.google.com/open?id=1yY6ewZPSt5SGkZ8zMCUXNSrxXHsW9ivz'
  },
  {
    id: 'oluwatoke-evelyn-faeji',
    firstName: 'Oluwatoke',
    middleName: 'Evelyn',
    lastName: 'Faeji',
    role: 'Head of Partnership and Communication',
    email: 'oluwatoke.evelyn@coconoto.africa',
    personalEmail: 'faejioluwatoke@gmail.com',
    phone: '+2349075775276',
    linkedIn:
      'https://www.linkedin.com/in/oluwatoke-faeji-349684251?utm_source=share_via&utm_content=profile&utm_medium=member_ios',
    profileImage: OluwatokeFaejiPhoto,
    description:
      'Oluwatoke is a passionate environmentalist and marine science student with experience in climate advocacy, environmental education, waste management, project management, and community-driven sustainability initiatives.',
    dateOfBirth: 'May 25',
    courseOfStudy: 'Fisheries',
    institution: 'University of Lagos',
    headshotUrl: 'https://drive.google.com/open?id=1gL1Qe5z354zqJYhh6O7BUTQiw1EzHceZ'
  },
  {
    id: 'timilehin-favour-oluwayemi',
    firstName: 'Timilehin',
    middleName: 'Favour',
    lastName: 'Oluwayemi',
    role: 'Customer Care & Social Media Representative',
    email: 'timilehin.favour@coconoto.africa',
    personalEmail: 'oluwayemitimilehin@gmail.com',
    phone: '+2348108767512',
    linkedIn:
      'https://www.linkedin.com/in/timilehin-oluwayemi-6963a32ab?utm_source=share&utm_campaign=share_via&utm_content=profile&utm_medium=ios_app',
    profileImage: TimilehinOluwayemiPhoto,
    description:
      'Timilehin is passionate about driving personal growth and operational development, with strong customer service, communication, and organizational skills.',
    dateOfBirth: 'August 19',
    courseOfStudy: 'Literature-in-English',
    institution: 'Obafemi Awolowo University',
    headshotUrl: 'https://drive.google.com/open?id=1k_AKRoXzBWo67DkwzeHKLhnrPVSdTdHH'
  },
  {
    id: 'tunmise-ajibola-oyeyode',
    firstName: 'Tunmise',
    middleName: 'Ajibola',
    lastName: 'Oyeyode',
    role: 'UIUX Designer',
    email: 'Oyeyodetunmise30@gmail.com',
    phone: '+2347080021562',
    linkedIn:
      'https://www.linkedin.com/in/tunmise-oyeyode-9b07b024a?utm_source=share&utm_campaign=share_via&utm_content=profile&utm_medium=ios_app',
    profileImage: TunmisePhoto,
    description:
      'I am a passionate and adaptable professional with a background in Agriculture having graduated from the university of Ilorin as an agriculture student, alongside this I\'m a UI/UX and product designer. I have developed strong skills in user research, wireframing, prototyping, visual/interface design, and creating user-centered digital experiences using tools such as Figma. Agriculture and Tech has always been my passion and this opportunity to combine the two and do something great really excites me. I enjoy learning new skills, working on meaningful projects, and finding creative solutions to real-world problems.',
    dateOfBirth: 'September 14',
    courseOfStudy: 'Agriculture',
    institution: 'University of Ilorin',
    headshotUrl: 'https://drive.google.com/open?id=12PRCfAfnQRwLc3Wo0XIv8zLJq4oWPdUJ'
  }
];

const SHARED_BLOG_ADMIN_ID = '00000000-0000-0000-0000-000000000001';

export interface BlogAuthorProfile {
  fullName: string;
  role: string;
  profileImage: string;
}

const teamDisplayName = (profile: Profile) =>
  `${profile.firstName} ${profile.lastName}`;

const teamFullName = (profile: Profile) =>
  `${profile.firstName}${profile.middleName ? ` ${profile.middleName}` : ''} ${profile.lastName}`;

/** Team members who can be picked as the author of a blog post. */
export interface TeamAuthorOption {
  id: string;
  name: string;
  role: string;
  image: string;
}

export const teamAuthorOptions: TeamAuthorOption[] = profiles.map((profile) => ({
  id: profile.id,
  name: teamDisplayName(profile),
  role: profile.role,
  image: profile.profileImage,
}));

export const DEFAULT_BLOG_AUTHOR_ID = 'mojolaoluwa-abiodun';

/** Resolve a team profile id (stored on the post) to a public author block. */
export const getBlogAuthorById = (id?: string | null): BlogAuthorProfile | null => {
  if (!id) return null;
  const profile = profiles.find((p) => p.id === id);
  if (!profile) return null;
  return {
    fullName: teamDisplayName(profile),
    role: profile.role,
    profileImage: profile.profileImage,
  };
};

export const getBlogAuthorProfile = (
  author?: {
    id?: string;
    username?: string;
    fullname?: string;
    profile_img?: string;
    bio?: string;
  },
  authorProfileId?: string | null
): BlogAuthorProfile => {
  // A team member explicitly picked in the editor always wins.
  const picked = getBlogAuthorById(authorProfileId);
  if (picked) return picked;

  const jola = profiles.find((profile) => profile.id === DEFAULT_BLOG_AUTHOR_ID);

  // Every published post was authored through the shared admin account, but
  // the person who actually wrote them is Jola. Attribute those posts to her
  // team profile so readers see a real name, role, and photo.
  if (
    !author ||
    author.id === SHARED_BLOG_ADMIN_ID ||
    author.username === 'admin' ||
    author.fullname === 'Coconoto Admin'
  ) {
    if (jola) {
      return {
        fullName: teamDisplayName(jola),
        role: jola.role,
        profileImage: jola.profileImage,
      };
    }
  }

  const name = (author?.fullname || author?.username || '').trim().toLowerCase();
  const team = profiles.find((profile) =>
    [
      teamFullName(profile),
      `${profile.firstName} ${profile.lastName}`,
      profile.email.split('@')[0],
    ].some((candidate) => candidate.toLowerCase() === name)
  );

  if (team) {
    return {
      fullName: teamDisplayName(team),
      role: team.role,
      profileImage: team.profileImage,
    };
  }

  return {
    fullName: author?.fullname || author?.username || 'Coconoto Team',
    role: author?.bio || '',
    profileImage: author?.profile_img || '',
  };
};
