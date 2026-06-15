import * as React from "react";

type TrophyRankIconProps = React.SVGProps<SVGSVGElement>;

export function TrophyRankIcon({ ...props }: TrophyRankIconProps) {
  const gradientId = React.useId().replace(/:/g, "");

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="100"
      height="100"
      viewBox="0 0 100 100"
      fill="none"
      aria-hidden="true"
      {...props}
    >
      <g clipPath={`url(#clip-${gradientId})`}>
        <path
          d="M29.3893 47.6883L26.0246 46.8471C14.2658 43.9061 5.85938 33.1908 5.85938 21.0715V17.5781H21.8762C23.4955 17.5781 24.8059 16.2678 24.8059 14.6484C24.8059 13.0291 23.4955 11.7188 21.8762 11.7188H2.92969C1.31035 11.7188 0 13.0291 0 14.6484V21.0715C0 35.8859 10.2318 48.9357 24.6055 52.5291L27.9701 53.3703C29.5281 53.7645 31.1273 52.8189 31.5207 51.2389C31.9154 49.6709 30.96 48.0803 29.3893 47.6883Z"
          fill={`url(#paint0-${gradientId})`}
        />
        <path
          d="M97.0703 11.7188H78.1238C76.5045 11.7188 75.1942 13.0291 75.1942 14.6484C75.1942 16.2678 76.5045 17.5781 78.1238 17.5781H94.1406V22.3818C94.1406 33.9918 86.4981 44.3037 75.4145 47.7514L68.8713 49.7885C67.3264 50.2691 66.4623 51.9113 66.943 53.4563C67.4215 54.9895 69.0487 55.8641 70.6108 55.3846L77.1539 53.3475C90.701 49.1303 100 36.5695 100 22.3818V14.6484C100 13.0291 98.6897 11.7188 97.0703 11.7188Z"
          fill={`url(#paint1-${gradientId})`}
        />
        <path
          d="M41.2109 58.7891H58.7891V88.2812H41.2109V58.7891Z"
          fill={`url(#paint2-${gradientId})`}
        />
        <path
          d="M50 58.7891H58.7891V88.2812H50V58.7891Z"
          fill={`url(#paint3-${gradientId})`}
        />
        <path
          d="M70.5078 85.3516V97.0703C70.5078 98.7107 69.2189 100 67.5781 100H32.4219C30.7811 100 29.4922 98.7107 29.4922 97.0703V85.3516C29.4922 80.4881 33.4178 76.5625 38.2812 76.5625H61.7188C66.5822 76.5625 70.5078 80.4881 70.5078 85.3516Z"
          fill={`url(#paint4-${gradientId})`}
        />
        <path
          d="M70.5078 85.3516V97.0703C70.5078 98.7107 69.2189 100 67.5781 100H50V76.5625H61.7188C66.5822 76.5625 70.5078 80.4881 70.5078 85.3516Z"
          fill={`url(#paint5-${gradientId})`}
        />
        <path
          d="M82.2264 3.22266L78.7109 38.6914C77.1873 53.5154 64.8824 64.6484 49.9998 64.6484C35.1172 64.6484 22.8123 53.5154 21.2887 38.6914L17.7732 3.22266C17.6559 1.58184 18.8279 0.175586 20.41 0H79.5896C81.1717 0.175586 82.3437 1.58184 82.2264 3.22266Z"
          fill={`url(#paint6-${gradientId})`}
        />
        <path
          d="M82.2266 3.22266L78.7111 38.6914C77.1875 53.5154 64.8826 64.6484 50 64.6484V0H79.5898C81.1719 0.175586 82.3439 1.58184 82.2266 3.22266Z"
          fill={`url(#paint7-${gradientId})`}
        />
        <path
          d="M88.0859 2.92969C88.0859 4.57012 86.7971 5.85938 85.1562 5.85938H14.8438C13.2029 5.85938 11.9141 4.57012 11.9141 2.92969C11.9141 1.28887 13.2029 0 14.8438 0H85.1562C86.7971 0 88.0859 1.28887 88.0859 2.92969Z"
          fill={`url(#paint8-${gradientId})`}
        />
        <path
          d="M88.0859 2.92969C88.0859 4.57012 86.7971 5.85938 85.1562 5.85938H50V0H85.1562C86.7971 0 88.0859 1.28887 88.0859 2.92969Z"
          fill={`url(#paint9-${gradientId})`}
        />
        <path
          d="M50 12.8633C50.8971 12.8633 51.7659 13.3114 52.1943 14.1201L56.1729 22.1934L56.2881 22.4287L56.5469 22.4668L65.5107 23.8145L65.5254 23.8164C67.5039 24.0579 68.3382 26.5296 66.8789 27.9404L66.8779 27.9424L60.374 34.2705L60.1865 34.4531L60.2295 34.7109L61.7529 43.8135V43.8145C62.0939 45.8135 59.9984 47.3105 58.2607 46.3936H58.2598L50.2324 42.1748L50 42.0527L49.7676 42.1748L41.7402 46.3936H41.7393C40.0016 47.3106 37.9061 45.8135 38.2471 43.8145V43.8135L39.7705 34.7109L39.8135 34.4531L39.626 34.2705L33.1221 27.9424L33.1211 27.9404L32.9902 27.8057C31.7554 26.4239 32.5053 24.1999 34.292 23.8457L34.4746 23.8164L34.4883 23.8145L43.4531 22.4668L43.7119 22.4287L43.8271 22.1934L47.8047 14.1211C48.2331 13.312 49.1026 12.8633 50 12.8633Z"
          fill={`url(#paint10-${gradientId})`}
          stroke="#FFF5E9"
        />
        <path
          d="M67.2266 28.3006L60.7227 34.6289L62.2461 43.7307C62.6559 46.1328 60.1365 47.9492 58.0271 46.8359L50 42.6172V12.3633C51.0547 12.3633 52.1094 12.8908 52.6367 13.8867L56.6211 21.9727L65.5857 23.3201C67.9883 23.6131 68.9844 26.6014 67.2266 28.3006Z"
          fill={`url(#paint11-${gradientId})`}
        />
        <path
          d="M76.3672 97.0703C76.3672 98.7107 75.0783 100 73.4375 100H26.5625C24.9217 100 23.6328 98.7107 23.6328 97.0703C23.6328 95.4295 24.9217 94.1406 26.5625 94.1406H73.4375C75.0783 94.1406 76.3672 95.4295 76.3672 97.0703Z"
          fill={`url(#paint12-${gradientId})`}
        />
        <path
          d="M76.3672 97.0703C76.3672 98.7107 75.0783 100 73.4375 100H50V94.1406H73.4375C75.0783 94.1406 76.3672 95.4295 76.3672 97.0703Z"
          fill={`url(#paint13-${gradientId})`}
        />
      </g>
      <defs>
        <linearGradient
          id={`paint0-${gradientId}`}
          x1="15.8048"
          y1="11.7188"
          x2="15.8048"
          y2="53.4597"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#FFF5E9" />
          <stop offset="1" stopColor="#FBBF24" />
        </linearGradient>
        <linearGradient
          id={`paint1-${gradientId}`}
          x1="83.405"
          y1="11.7187"
          x2="83.405"
          y2="55.5161"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#FFF5E9" />
          <stop offset="1" stopColor="#FBBF24" />
        </linearGradient>
        <linearGradient
          id={`paint2-${gradientId}`}
          x1="50"
          y1="58.7891"
          x2="50"
          y2="88.2812"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#FFF5E9" />
          <stop offset="1" stopColor="#FBBF24" />
        </linearGradient>
        <linearGradient
          id={`paint3-${gradientId}`}
          x1="54.3945"
          y1="58.7891"
          x2="54.3945"
          y2="88.2812"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#FFF5E9" />
          <stop offset="1" stopColor="#FBBF24" />
        </linearGradient>
        <linearGradient
          id={`paint4-${gradientId}`}
          x1="50"
          y1="76.5625"
          x2="50"
          y2="100"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#FFF5E9" />
          <stop offset="1" stopColor="#FBBF24" />
        </linearGradient>
        <linearGradient
          id={`paint5-${gradientId}`}
          x1="60.2539"
          y1="76.5625"
          x2="60.2539"
          y2="100"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#FFF5E9" />
          <stop offset="1" stopColor="#FBBF24" />
        </linearGradient>
        <linearGradient
          id={`paint6-${gradientId}`}
          x1="49.9998"
          y1="0"
          x2="49.9998"
          y2="64.6484"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#FFF5E9" />
          <stop offset="1" stopColor="#FBBF24" />
        </linearGradient>
        <linearGradient
          id={`paint7-${gradientId}`}
          x1="66.1173"
          y1="0"
          x2="66.1173"
          y2="64.6484"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#FFF5E9" />
          <stop offset="1" stopColor="#FBBF24" />
        </linearGradient>
        <linearGradient
          id={`paint8-${gradientId}`}
          x1="50"
          y1="0"
          x2="50"
          y2="5.85938"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#FFF5E9" />
          <stop offset="1" stopColor="#FBBF24" />
        </linearGradient>
        <linearGradient
          id={`paint9-${gradientId}`}
          x1="69.043"
          y1="0"
          x2="69.043"
          y2="5.85938"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#FFF5E9" />
          <stop offset="1" stopColor="#FBBF24" />
        </linearGradient>
        <linearGradient
          id={`paint10-${gradientId}`}
          x1="49.9998"
          y1="12.3633"
          x2="49.9998"
          y2="47.1713"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#FFF5E9" />
          <stop offset="1" stopColor="#FBBF24" />
        </linearGradient>
        <linearGradient
          id={`paint11-${gradientId}`}
          x1="59.059"
          y1="12.3633"
          x2="59.059"
          y2="47.1715"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#FFF5E9" />
          <stop offset="1" stopColor="#FBBF24" />
        </linearGradient>
        <linearGradient
          id={`paint12-${gradientId}`}
          x1="50"
          y1="94.1406"
          x2="50"
          y2="100"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#FFF5E9" />
          <stop offset="1" stopColor="#FBBF24" />
        </linearGradient>
        <linearGradient
          id={`paint13-${gradientId}`}
          x1="63.1836"
          y1="94.1406"
          x2="63.1836"
          y2="100"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#FFF5E9" />
          <stop offset="1" stopColor="#FBBF24" />
        </linearGradient>
        <clipPath id={`clip-${gradientId}`}>
          <rect width="100" height="100" fill="white" />
        </clipPath>
      </defs>
    </svg>
  );
}
