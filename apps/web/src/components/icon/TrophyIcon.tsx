import type { SVGProps } from "react";

export function TrophyIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 100 100"
      fill="none"
      {...props}
    >
      <defs>
        <linearGradient
          id="trophy-gradient-1"
          x1="50"
          y1="0"
          x2="50"
          y2="100"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#FFF5E9" />
          <stop offset="1" stopColor="#FBBF24" />
        </linearGradient>
        <linearGradient
          id="trophy-gradient-2"
          x1="15.8"
          y1="11.7"
          x2="15.8"
          y2="53.5"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#FFF5E9" />
          <stop offset="1" stopColor="#FBBF24" />
        </linearGradient>
        <linearGradient
          id="trophy-gradient-3"
          x1="83.4"
          y1="11.7"
          x2="83.4"
          y2="55.5"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#FFF5E9" />
          <stop offset="1" stopColor="#FBBF24" />
        </linearGradient>
        <linearGradient
          id="trophy-gradient-star"
          x1="50"
          y1="12.36"
          x2="50"
          y2="47.17"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#FFF5E9" />
          <stop offset="1" stopColor="#FBBF24" />
        </linearGradient>
        <clipPath id="trophy-clip">
          <rect width="100" height="100" fill="white" />
        </clipPath>
      </defs>
      <g clipPath="url(#trophy-clip)">
        <path
          d="M29.389 47.688l-3.365-.841C14.266 43.906 5.86 33.19 5.86 21.071V17.578h16.017c1.62 0 2.93-1.31 2.93-2.93 0-1.619-1.31-2.929-2.93-2.929H2.93C1.31 11.72 0 13.029 0 14.648v6.423c0 14.814 10.232 27.864 24.606 31.458l3.365.84c1.558.395 3.157-.55 3.55-2.13.395-1.568-.55-3.159-2.131-3.55Z"
          fill="url(#trophy-gradient-2)"
        />
        <path
          d="M97.07 11.719H78.124c-1.62 0-2.93 1.31-2.93 2.93 0 1.62 1.31 2.93 2.93 2.93h16.016v4.803c0 11.61-7.642 21.922-18.726 25.37l-6.543 2.037c-1.545.48-2.409 2.122-1.928 3.668.478 1.533 2.106 2.408 3.668 1.928l6.543-2.037C90.7 49.13 100 36.57 100 22.382v-7.734c0-1.619-1.31-2.929-2.93-2.929Z"
          fill="url(#trophy-gradient-3)"
        />
        {/* Cup stem */}
        <path
          d="M41.21 58.79h17.58v29.49H41.21V58.79Z"
          fill="url(#trophy-gradient-1)"
        />
        {/* Cup base frame */}
        <path
          d="M70.508 85.352v11.718c0 1.64-1.29 2.93-2.93 2.93H32.422c-1.64 0-2.93-1.29-2.93-2.93V85.352c0-4.864 3.926-8.79 8.79-8.79h23.437c4.864 0 8.79 3.926 8.79 8.79Z"
          fill="url(#trophy-gradient-1)"
        />
        {/* Cup body */}
        <path
          d="M82.227 3.223l-3.516 35.468C77.187 53.515 64.882 64.648 50 64.648c-14.883 0-27.188-11.133-28.711-25.957L17.773 3.223c-.117-1.64 1.055-3.047 2.637-3.223h56.18c1.582.176 2.754 1.582 2.637 3.223Z"
          fill="url(#trophy-gradient-1)"
        />
        {/* Cup rim */}
        <path
          d="M88.086 2.93c0 1.64-1.29 2.93-2.93 2.93H14.844c-1.64 0-2.93-1.29-2.93-2.93 0-1.64 1.29-2.93 2.93-2.93h70.312c1.64 0 2.93 1.29 2.93 2.93Z"
          fill="url(#trophy-gradient-1)"
        />
        {/* Star */}
        <path
          d="M50 12.863c.897 0 1.766.448 2.194 1.257l3.978 8.073.115.235.26.038 8.963 1.348.015.002c1.978.241 2.812 2.713 1.353 4.124l-.001.002-6.504 6.328-.187.183.043.258 1.523 9.103v.001c.341 1.999-1.754 3.496-3.492 2.58h-.001l-8.027-4.22-.232-.121-.233.121-8.027 4.22h-.001c-1.738.917-3.833-.58-3.492-2.58v-.001l1.523-9.103.044-.258-.188-.183-6.504-6.328-.001-.002-.131-.135c-1.235-1.382-.486-3.605 1.302-3.959l.182-.03.014-.001 8.965-1.348.26-.038.115-.235 3.978-8.072c.428-.81 1.297-1.258 2.194-1.258Z"
          fill="url(#trophy-gradient-star)"
          stroke="#FFF5E9"
        />
        <path
          d="M76.367 97.07c0 1.64-1.289 2.93-2.93 2.93H26.563c-1.64 0-2.93-1.29-2.93-2.93 0-1.64 1.29-2.93 2.93-2.93h46.875c1.64 0 2.93 1.29 2.93 2.93Z"
          fill="url(#trophy-gradient-1)"
        />
      </g>
    </svg>
  );
}
